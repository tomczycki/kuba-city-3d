import { DefaultRenderingPipeline, Engine, Scene, Color3, Vector3, type Mesh } from '@babylonjs/core';
import { CARS, getCar } from '../config/cars';
import { defaultMods } from '../config/tuning';
import type { ImpactResult } from '../entities/carDamage';
import { MISSIONS, type MissionDef } from '../config/missions';
import { getLevel } from '../config/difficulty';
import { RACES } from '../config/races';
import { Navigation, type NavTarget } from '../nav/navigation';
import { snapToRoad } from '../nav/roadGraph';
import { streetAt } from '../config/world';
import { Car } from '../entities/car';
import { CameraRig } from '../entities/cameraRig';
import { Player } from '../entities/player';
import { Mats } from '../gfx/materials';
import { MissionManager } from '../missions/missionManager';
import { Physics } from '../physics/physics';
import { DialogUI } from '../ui/dialog';
import { Hud } from '../ui/hud';
import { MapRenderer, type MapMarker, type MapPick, type MapState } from '../ui/minimap';
import { City } from '../world/city';
import { Coins } from '../world/coins';
import { Effects } from '../world/effects';
import { MissionNpcs } from '../world/npcs';
import { WorkshopSite, buildTowTruck } from '../world/workshop';
import { WorkshopUI } from '../ui/workshop';
import { WorkshopFlow } from './workshopFlow';
import { RaceFlow } from './raceFlow';
import { ACHIEVEMENTS, Progress, levelOf } from './progress';
import { WORLD } from '../config/world';
import { Sky } from '../world/sky';
import { AudioManager } from './audio';
import { Speech } from './speech';
import { SettingsUI } from '../ui/settings';
import { Emitter, type GameEvents } from './events';
import { Input } from './input';
import { SaveSystem } from './save';

const STEP = 1 / 60;
const $ = (id: string) => document.getElementById(id)!;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

type State = 'loading' | 'menu' | 'play';

export class Game {
  engine!: Engine;
  scene!: Scene;
  phys = new Physics();
  mats!: Mats;
  sky!: Sky;
  city!: City;
  coins!: Coins;
  fx!: Effects;
  player!: Player;
  cars: Car[] = [];
  rig!: CameraRig;
  npcs!: MissionNpcs;
  input!: Input;
  hud = new Hud();
  audio = new AudioManager();
  save = new SaveSystem();
  events = new Emitter<GameEvents>();
  missions = new MissionManager(this.save, this.events);
  dialog!: DialogUI;
  speech!: Speech;
  settings!: SettingsUI;
  ws!: WorkshopFlow;
  race!: RaceFlow;
  progress = new Progress(this.save);
  private blockCheck = 0;
  private pendingLevels: number[] = [];
  map!: MapRenderer;
  nav!: Navigation;

  state: State = 'loading';
  inCar: Car | null = null;
  private t = 0;
  private acc = 0;
  private mapOpen = false;
  private paused = false;
  private buyPending: { id: string; until: number } | null = null;
  private garagePos = { x: 0, z: -100, rot: 0 };
  private markers: MapMarker[] = [];
  private objTimer = 0;
  private saveTimer = 0;
  private lastPlayerRun = false;
  freeCam: { p: Vector3; t: Vector3 } | null = null;
  private mapSel: NavTarget | null = null;
  private arriveTimer = 0;
  private skidT = 0;

  get uiOpen(): boolean {
    return !!document.getElementById('levelUp') && !document.getElementById('levelUp')!.classList.contains('hidden') || this.dialog.open || this.mapOpen || this.paused || this.settings.open || !!this.ws?.active || !!this.race?.locked || !!this.player?.animating;
  }

  // ------------------------------------------------------------------ INIT
  async init(canvas: HTMLCanvasElement): Promise<void> {
    const setLoad = async (p: number, text: string) => {
      $('loadBar').style.width = `${p}%`;
      $('loadText').textContent = text;
      await nextFrame();
    };
    await setLoad(5, 'Uruchamiamy silnik…');
    this.engine = new Engine(canvas, true, { stencil: false, antialias: true, powerPreference: 'high-performance' }, true);
    this.engine.setHardwareScalingLevel(1 / Math.min(1.75, window.devicePixelRatio || 1));
    this.scene = new Scene(this.engine);
    this.scene.skipPointerMovePicking = true;
    this.scene.autoClearDepthAndStencil = true;
    this.mats = new Mats(this.scene);
    this.input = new Input(canvas);
    canvas.focus();

    await setLoad(15, 'Fizyka…');
    await this.phys.init();

    await setLoad(30, 'Niebo i światło…');
    this.sky = new Sky(this.scene, this.mats, this.save.data.settings.shadows);

    await setLoad(45, 'Budujemy miasto…');
    this.city = new City(this.scene, this.mats, this.phys, this.sky.shadows);
    this.city.build();
    this.sky.shadows.getShadowMap()!.renderList = this.city.meshes.filter((m) => m.name.startsWith('block_') || m.name === 'roads');
    for (const m of this.city.meshes) m.receiveShadows = true;
    this.sky.shadows.getShadowMap()!.refreshRate = 1;

    await setLoad(70, 'Monety, samochody i ludzie…');
    this.fx = new Effects(this.scene);
    this.coins = new Coins(this.scene, this.mats, this.city.coins, new Set(this.save.data.coinsTaken), this.phys);
    this.setupCars();
    this.setupPlayer();
    this.rig = new CameraRig(this.scene, this.phys);
    this.npcs = new MissionNpcs(this.scene, this.mats, this.city);
    this.sky.shadows.addShadowCaster(this.player.model.body.getChildMeshes()[0]);

    await setLoad(85, 'Interfejs…');
    this.setupPipeline();
    this.speech = new Speech(this.save, {
      duck: (on) => this.audio.duck(on),
      toast: (t, k) => this.hud.toast(t, k),
      soundOn: () => this.audio.sound,
    });
    this.dialog = new DialogUI(this.audio, this.missions, this.speech);
    this.race = new RaceFlow(this);
    this.ws = new WorkshopFlow(this, new WorkshopSite(this.scene, this.mats, this.city, this.phys), new WorkshopUI(this.audio), buildTowTruck(this.scene, this.mats));
    this.settings = new SettingsUI(this.save, this.speech, this.audio, {
      onGraphics: (q) => this.applyGraphics(q),
      onGps: () => {
        this.nav.lightsOn = this.save.data.settings.gpsLights;
        this.nav.voiceOn = this.save.data.settings.gpsVoice;
      },
      onChange: () => this.syncButtons(),
    });
    this.map = new MapRenderer(this.city.map);
    this.nav = new Navigation(this.scene);
    this.nav.lightsOn = this.save.data.settings.gpsLights;
    this.nav.voiceOn = this.save.data.settings.gpsVoice;
    this.nav.onSay = (t) => this.speech.speak(t, 'pl');
    this.nav.onArrive = (t) => this.onArrive(t);
    this.buildMarkers();
    this.bindUi();

    this.audio.sound = this.save.data.settings.sound;
    this.audio.music = this.save.data.settings.music;
    this.hud.setMoney(this.save.data.money);
    this.hud.setCoinsLeft(this.coins.remaining);

    this.events.on('money', ({ total, delta }) => {
      this.hud.setMoney(total, delta);
    });
    this.events.on('toast', ({ text, kind }) => this.hud.toast(text, kind));
    this.progress.onChange = () => this.refreshLevel();
    this.progress.onLevelUp = (lv) => {
      this.pendingLevels.push(lv);
      this.flushLevelUp();
    };
    this.progress.onAchievement = (a) => this.hud.toast(`🏆 Osiągnięcie: ${a.icon} ${a.name}!`, 'good');
    this.refreshLevel();
    this.events.on('missionDone', ({ id, stars }) => {
      this.progress.missionDone(id, stars);
      this.hud.toast(`Misja ukończona: ${MISSIONS.find((m) => m.id === id)?.title}!`, 'good');
    });

    await setLoad(100, 'Gotowe!');
    $('loading').classList.add('hidden');
    this.state = 'menu';
    this.showStart();
    this.engine.runRenderLoop(() => this.frame());
    window.addEventListener('resize', () => this.engine.resize());
    window.addEventListener('beforeunload', () => this.persist(true));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.persist(true);
    });
  }

  /**
   * Trzy poziomy grafiki (każdy świadomie tańszy od poprzedniego):
   *  - Wysoka: rozdzielczość do 1,75× (ostre ekrany), bloom pół-rozdz., FXAA, cień 2048 co klatkę.
   *  - Średnia: rozdzielczość do 1,25×, lekki bloom (ćwierć-rozdz., mały kernel), FXAA, cień 1024 co 2. klatkę.
   *  - Niska: rozdzielczość 0,8× (renderujemy 80% pikseli), bez bloomu/FXAA/winiety/cieni, mniej świateł i cząsteczek.
   */
  applyGraphics(q: 'low' | 'medium' | 'high'): void {
    this.save.data.settings.graphics = q;
    const dpr = window.devicePixelRatio || 1;
    const scale = q === 'high' ? Math.min(dpr, 1.75) : q === 'medium' ? Math.min(dpr, 1.25) : 0.8;
    this.engine.setHardwareScalingLevel(1 / scale);
    const p = this.pipe;
    if (p) {
      p.bloomEnabled = q !== 'low';
      p.bloomScale = q === 'high' ? 0.5 : 0.25;
      p.bloomKernel = q === 'high' ? 48 : 24;
      p.fxaaEnabled = q !== 'low';
      p.imageProcessing.vignetteEnabled = q !== 'low';
    }
    const sm = this.sky.shadows.getShadowMap();
    const shadowsOn = this.save.data.settings.shadows && q !== 'low';
    if (sm) {
      sm.refreshRate = q === 'high' ? 1 : 2;
      const size = q === 'high' ? 2048 : 1024;
      if (shadowsOn && sm.getSize().width !== size) sm.resize(size);
    }
    this.sky.sun.shadowEnabled = shadowsOn;
    this.fx.quality = q === 'low' ? 0.4 : q === 'medium' ? 0.7 : 1;
    this.save.markDirty();
  }

  pipe: DefaultRenderingPipeline | null = null;

  private setupPipeline(): void {
    const p = new DefaultRenderingPipeline('pipe', true, this.scene, [this.rig.camera]);
    this.pipe = p;
    p.fxaaEnabled = true;
    p.bloomEnabled = true;
    p.bloomThreshold = 0.88;
    p.bloomWeight = 0.22;
    p.bloomKernel = 48;
    p.bloomScale = 0.5;
    p.imageProcessingEnabled = true;
    p.imageProcessing.contrast = 1.18;
    p.imageProcessing.exposure = 1.05;
    p.imageProcessing.vignetteEnabled = true;
    p.imageProcessing.vignetteWeight = 1.6;
    p.imageProcessing.vignetteColor.set(0.1, 0.15, 0.3, 0);
    void Color3;
  }

  /** (ponownie) rejestruje siatkę nadwozia jako rzucającą cień; usuwa zniszczone */
  private registerCaster(m: Mesh): void {
    const sm = this.sky.shadows.getShadowMap();
    if (sm?.renderList) sm.renderList = sm.renderList.filter((x) => !x.isDisposed());
    this.sky.shadows.addShadowCaster(m);
  }

  private setupCars(): void {
    const g = this.city.anchor('garage');
    if (g) this.garagePos = { x: g.door.x, z: g.door.z, rot: g.rot };
    CARS.forEach((def, i) => {
      const slot = g?.slots[i] ?? { x: -20 + i * 6, z: -110, rot: 0 };
      const sv = this.save.data.carPos[def.id];
      const st = (this.save.data.carState[def.id] ??= { hp: 100, mods: defaultMods(def.body, def.plate) });
      const car = new Car(def, this.scene, this.mats, this.phys, sv?.x ?? slot.x, sv?.z ?? slot.z, sv?.yaw ?? slot.rot, st);
      car.onChange = () => this.save.markDirty();
      car.onBody = (m) => this.registerCaster(m);
      for (const m of car.model.meshes()) this.registerCaster(m);
      car.setLocked(!this.save.data.unlockedCars.includes(def.id));
      this.cars.push(car);
    });
  }

  private setupPlayer(): void {
    const s = this.save.data.player;
    const gp = this.garagePos;
    // pozycja startowa: przed garażem, twarzą do niego
    const fx = Math.sin(gp.rot),
      fz = Math.cos(gp.rot);
    const x = s?.x ?? gp.x + fx * 2.5,
      z = s?.z ?? gp.z + fz * 2.5;
    const yaw = s?.yaw ?? gp.rot + Math.PI;
    this.player = new Player(this.scene, this.mats, this.phys, x, z, yaw);
    this.player.carSurfaces = () => this.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.def.width, l: c.def.length }));
    this.player.postStep();
    const inCarId = this.save.data.inCar;
    if (inCarId) {
      const car = this.cars.find((c) => c.def.id === inCarId);
      if (car && !car.locked) this.enterCar(car, true);
    }
  }

  private buildMarkers(): void {
    this.markers = [];
  }

  // ------------------------------------------------------------------ UI
  private showStart(): void {
    $('start').classList.remove('hidden');
    const has = this.save.hasSave() && (this.save.data.money > 0 || Object.keys(this.save.data.missions).length > 0 || this.save.data.player);
    $('btnContinue').textContent = has ? '▶ Kontynuuj' : '▶ Graj!';
    $('btnNew').classList.toggle('hidden', !has);
    $('btnContinue').onclick = () => this.begin();
    $('btnNew').onclick = () => {
      if (confirm('Na pewno zacząć od nowa? Stracisz zapisane postępy.')) {
        this.save.reset();
        location.reload();
      }
    };
  }

  private begin(): void {
    this.audio.start();
    this.audio.apply();
    $('start').classList.add('hidden');
    this.hud.show(true);
    this.state = 'play';
    this.rig.snap(this.inCar?.x ?? this.player.x, this.inCar?.z ?? this.player.z, this.inCar?.yaw ?? this.player.yaw);
    ($('game') as HTMLCanvasElement).focus();
    this.syncButtons();
    this.applyGraphics(this.save.data.settings.graphics);
  }

  private syncButtons(): void {
    this.audio.sound = this.save.data.settings.sound;
    this.audio.music = this.save.data.settings.music;
    this.audio.apply();
    $('bSound').classList.toggle('off', !this.audio.sound);
    $('bMusic').classList.toggle('off', !this.audio.music || !this.audio.sound);
  }

  private bindUi(): void {
    $('bMap').onclick = () => this.toggleMap();
    $('mapClose').onclick = () => this.toggleMap(false);
    $('bHelp').onclick = () => this.setPaused(true);
    $('pResume').onclick = () => this.setPaused(false);
    $('pSave').onclick = () => {
      this.persist(true);
      this.hud.toast('Gra zapisana! 💾', 'good');
    };
    $('pNew').onclick = () => {
      if (confirm('Na pewno zacząć od nowa? Stracisz zapisane postępy.')) {
        this.save.reset();
        location.reload();
      }
    };
    $('bSound').onclick = () => {
      this.audio.sound = !this.audio.sound;
      this.save.data.settings.sound = this.audio.sound;
      this.audio.apply();
      this.syncButtons();
      this.save.markDirty();
    };
    $('bMusic').onclick = () => {
      this.audio.music = !this.audio.music;
      this.save.data.settings.music = this.audio.music;
      this.audio.apply();
      this.syncButtons();
      this.save.markDirty();
    };
    for (const id of ['bMap', 'bSound', 'bMusic', 'bHelp']) $(id).addEventListener('click', () => ($('game') as HTMLCanvasElement).focus());
    this.dialog.onClose = () => {
      ($('game') as HTMLCanvasElement).focus();
      this.ws.onDialogClosed(this.t);
    };
    $('pTow').onclick = () => {
      this.setPaused(false);
      this.ws.startTow();
    };
    $('pSettings').onclick = () => {
      $('pause').classList.add('hidden');
      this.settings.toggle(true);
    };
    $('btnSettings').onclick = () => this.settings.toggle(true);
    this.settings.onClose = () => {
      if (this.paused) $('pause').classList.remove('hidden');
      ($('game') as HTMLCanvasElement).focus();
    };
    // --- mapa interaktywna i GPS
    this.map.onPick = (p) => this.onMapPick(p);
    $('mzIn').onclick = () => this.map.zoomBy(1.4);
    $('mzOut').onclick = () => this.map.zoomBy(1 / 1.4);
    $('mzHome').onclick = () => this.map.resetView();
    $('gpsCancel').onclick = () => {
      this.nav.cancel();
      ($('game') as HTMLCanvasElement).focus();
    };
    this.nav.onChange = () => {
      if (!this.nav.active) $('gps').classList.add('hidden');
      if (this.mapOpen) this.showMapInfo();
    };
  }

  // ------------------------------------------------------------------ GPS / MAPA
  private playerPos(): { x: number; z: number; yaw: number } {
    const c = this.inCar;
    return c ? { x: c.x, z: c.z, yaw: c.yaw } : { x: this.player.x, z: this.player.z, yaw: this.player.yaw };
  }

  private missionTarget(def: MissionDef): NavTarget | null {
    const n = this.npcs.list.find((q) => q.def.id === def.id);
    return n ? { x: n.x, z: n.z, label: def.title, icon: def.icon, kind: 'mission', id: 'mission:' + def.id } : null;
  }

  startNav(t: NavTarget): void {
    const p = this.playerPos();
    this.nav.setTarget(t, p, p.yaw);
    this.hud.toast(`📍 GPS: ${t.label}`, 'good');
    this.audio.click();
  }

  private onMapPick(p: MapPick): void {
    if ('marker' in p) {
      const m = p.marker;
      this.map.selected = m.id ?? null;
      this.map.customPin = null;
      if (m.kind === 'mission') {
        const def = MISSIONS.find((q) => 'mission:' + q.id === m.id)!;
        this.mapSel = this.missionTarget(def);
      } else this.mapSel = { x: m.x, z: m.z, label: m.label ?? 'Cel', icon: m.icon, kind: m.kind === "garage" ? "garage" : m.kind === "workshop" ? "workshop" : m.kind === "race" ? "race" : "car", id: m.id };
    } else {
      const s = snapToRoad(p.point.x, p.point.z);
      this.map.selected = null;
      this.map.customPin = s.p;
      this.mapSel = { x: s.p.x, z: s.p.z, label: 'Własny punkt', icon: '📍', kind: 'custom' };
    }
    this.showMapInfo();
    this.audio.click();
  }

  private showMapInfo(): void {
    const box = $('mapInfo');
    const t = this.mapSel;
    if (!t) {
      box.innerHTML = '<div class="info-card"><h3>📍 GPS</h3><p>Kliknij misję, garaż albo dowolne miejsce na mapie, a potem „Ustaw GPS”.</p></div>';
      return;
    }
    const p = this.playerPos();
    const dist = Math.round(Navigation.distance(p, t));
    let extra = '';
    let desc = '';
    if (t.kind === 'mission') {
      const def = MISSIONS.find((q) => 'mission:' + q.id === t.id)!;
      const lv = getLevel(this.save.data.levels[def.subject]);
      desc = def.desc;
      extra = `<span>${lv.icon} ${lv.name}</span><span>🎁 do ${Math.round(lv.base * 1.2)} 🪙</span>`;
    } else if (t.kind === 'garage') desc = 'Tu parkują Twoje samochody.';
    else if (t.kind === 'workshop') desc = 'Naprawa i tuning samochodów.';
    else if (t.kind === 'race') desc = 'Wyścig na czas! Wjedź na start autem i naciśnij E. Do zdobycia medale i nagrody.';
    else if (t.kind === 'car') desc = 'Twój samochód.';
    else desc = 'Cel przesunięty na najbliższą ulicę.';
    const active = this.nav.active && this.nav.target && Math.hypot(this.nav.target.x - t.x, this.nav.target.z - t.z) < 1;
    box.innerHTML = `<div class="info-card"><h3>${t.icon} ${t.label}</h3><p>${desc}</p>
      <div class="info-row"><span>📏 ${dist} m</span>${extra}</div>
      <div class="menu-buttons" style="margin-top:8px">
        ${active ? '<button class="btn red" id="miCancel">✖ Anuluj GPS</button>' : '<button class="btn purple" id="miGps">📍 Ustaw GPS</button>'}
      </div></div>`;
    const go = document.getElementById('miGps');
    if (go) go.onclick = () => {
      this.startNav(t);
      this.toggleMap(false);
    };
    const cn = document.getElementById('miCancel');
    if (cn) cn.onclick = () => {
      this.nav.cancel();
      this.showMapInfo();
    };
  }

  private onArrive(t: NavTarget): void {
    this.audio.arrive();
    const el = $('arrive');
    el.classList.remove('hidden');
    el.style.animation = 'none';
    void el.offsetWidth;
    el.style.animation = '';
    this.arriveTimer = 3;
    $('gps').classList.add('hidden');
    if (this.save.data.settings.gpsVoice) this.speech.speak('Dotarłeś do celu.', 'pl');
    this.events.emit('toast', { text: `Jesteś na miejscu: ${t.label}`, kind: 'good' });
  }

  private updateGps(dt: number, x: number, z: number, heading: number, inCar: boolean): void {
    if (this.arriveTimer > 0) {
      this.arriveTimer -= dt;
      if (this.arriveTimer <= 0) $('arrive').classList.add('hidden');
    }
    const info = this.nav.update(dt, x, z, heading, inCar);
    const box = $('gps');
    if (!info || info.arrived || !this.nav.target) return;
    box.classList.remove('hidden');
    const turn = info.turn;
    const rot = !turn ? 0 : turn.dir === 'left' ? -90 : turn.dir === 'right' ? 90 : 180;
    ($('gpsArrow').firstElementChild as HTMLElement).style.transform = `rotate(${turn && turn.dist > 45 ? rot * 0 : rot}deg)`;
    const dirTxt = turn ? (turn.dir === 'left' ? 'w lewo' : turn.dir === 'right' ? 'w prawo' : 'zawróć') : '';
    const near = turn && turn.dist < 45;
    $('gpsTurn').textContent = turn ? (near ? `Skręć ${dirTxt}` : 'Jedź prosto') : 'Jedź prosto';
    $('gpsDist').textContent = turn ? `za ${Math.max(5, Math.round(turn.dist / 5) * 5)} m · cel: ${Math.round(info.remaining)} m` : `cel: ${Math.round(info.remaining)} m`;
    $('gpsName').textContent = `${this.nav.target.icon} ${this.nav.target.label}`;
  }

  private setPaused(v: boolean): void {
    if (this.dialog.open) return;
    this.paused = v;
    if (v) this.fillAchievements();
    $('pause').classList.toggle('hidden', !v);
    this.input.clear();
  }

  private toggleMap(force?: boolean): void {
    if (this.dialog.open || this.paused) return;
    this.mapOpen = force ?? !this.mapOpen;
    $('mapOverlay').classList.toggle('hidden', !this.mapOpen);
    this.input.clear();
    if (this.mapOpen) {
      this.fillMissionList();
      this.map.resetView();
      this.showMapInfo();
    }
  }

  private fillMissionList(): void {
    const list = $('missionList');
    list.innerHTML = MISSIONS.map((m) => {
      const p = this.missions.progress(m.id);
      const stars = p.bestStars ? '⭐'.repeat(p.bestStars) : '—';
      const lv = getLevel(this.save.data.levels[m.subject]);
      return `<div class="m-item ${this.map.selected === 'mission:' + m.id ? 'sel' : ''}" data-m="${m.id}"><span class="ic">${m.icon}</span><div>${m.title}<small>${m.npc.name} · ${lv.icon} ${lv.name} · ukończono ${p.done}×</small></div><span class="st">${stars}</span></div>`;
    }).join('');
    list.querySelectorAll<HTMLElement>('.m-item').forEach((el) => {
      el.onclick = () => {
        const def = MISSIONS.find((q) => q.id === el.dataset.m)!;
        const t = this.missionTarget(def);
        if (!t) return;
        this.map.selected = t.id ?? null;
        this.map.customPin = null;
        this.mapSel = t;
        this.map.focus(t.x, t.z);
        this.fillMissionList();
        this.showMapInfo();
      };
    });
    const d = this.save.data;
    $('statsBox').innerHTML = `<h3>Statystyki</h3><div>🪙 Zebrane monety: ${d.stats.coins}</div><div>🚗 Przejechano: ${(d.stats.meters / 1000).toFixed(1)} km</div><div>✅ Dobre odpowiedzi: ${d.stats.correct}/${d.stats.answers}</div>`;
  }

  // ------------------------------------------------------------------ AKCJE
  private enterCar(car: Car, silent = false): void {
    if (this.inCar || this.player.animating) return;
    const finish = () => {
      this.inCar = car;
      car.setOccupied(true);
      this.player.setActive(false);
      this.save.data.flags.enteredCar = true;
      this.save.data.currentCar = car.def.id;
      this.events.emit('enterCar', { id: car.def.id });
    };
    if (silent || this.state !== 'play') return finish();
    // animacja: podejście do drzwi od strony, z której stoi gracz
    const dx = this.player.x - car.x,
      dz = this.player.z - car.z;
    const lat = Math.cos(car.yaw) * dx - Math.sin(car.yaw) * dz;
    const door = car.local(Math.sign(lat || 1) * (car.def.width / 2 + 0.1), 0.3);
    this.audio.door();
    this.player.playSeat('in', this.player.model.root.position.x, this.player.model.root.position.z, door.x, door.z, car.yaw, finish);
  }

  exitCar(): void {
    const car = this.inCar;
    if (!car) return;
    if (Math.abs(car.speed) > 6) {
      this.events.emit('toast', { text: 'Zwolnij, żeby wysiąść! 🛑', kind: 'bad' });
      return;
    }
    const w = car.def.width / 2 + 1.0;
    const cands = [
      car.local(-w, 0),
      car.local(w, 0),
      car.local(0, -(car.def.length / 2 + 1.2)),
      car.local(0, car.def.length / 2 + 1.2),
      car.local(-w - 1, 2),
    ];
    let spot = cands.find((p) => this.phys.isFree(p.x, p.z, 0.5, car.body)) ?? car.local(-w - 2, 0);
    const dx = spot.x - car.x,
      dz = spot.z - car.z;
    const lat = Math.cos(car.yaw) * dx - Math.sin(car.yaw) * dz;
    const door = car.local(Math.sign(lat || 1) * (car.def.width / 2 - 0.2), 0.3);
    this.player.setActive(true);
    this.player.teleport(spot.x, spot.z, car.yaw);
    this.player.postStep();
    this.player.playSeat('out', door.x, door.z, spot.x, spot.z, car.yaw);
    car.setOccupied(false);
    this.inCar = null;
    this.audio.door();
    this.audio.setEngine(false, 0, 0);
    this.audio.setSkid(0);
    this.events.emit('exitCar', { id: car.def.id });
  }

  private interact(): void {
    const rs = this.inCar ? this.race.nearStart(this.inCar.x, this.inCar.z) : null;
    if (rs) return this.race.begin(rs);
    if (this.ws.canEnter(this.inCar ? this.inCar.x : this.player.x, this.inCar ? this.inCar.z : this.player.z, !!this.inCar)) {
      if (this.inCar || !this.cars.some((c) => Math.hypot(c.x - this.player.x, c.z - this.player.z) < 3.2)) return this.ws.enter();
    }
    if (this.inCar) return this.exitCar();
    const px = this.player.x,
      pz = this.player.z;
    let bestCar: Car | null = null;
    let bd = 4.6;
    for (const c of this.cars) {
      const d = Math.hypot(c.x - px, c.z - pz);
      if (d < bd) {
        bd = d;
        bestCar = c;
      }
    }
    const npc = this.npcs.nearest(px, pz, 4.6);
    const npcD = npc ? Math.hypot(npc.x - px, npc.z - pz) : 99;
    if (npc && npcD < bd) {
      this.audio.click();
      this.input.clear();
      this.dialog.openIntro(npc.def);
      return;
    }
    if (bestCar) {
      if (bestCar.locked) return this.tryBuy(bestCar);
      this.enterCar(bestCar);
    }
  }

  private tryBuy(car: Car): void {
    const price = car.def.price;
    const now = this.t;
    if (this.buyPending && this.buyPending.id === car.def.id && this.buyPending.until > now) {
      if (this.save.data.money >= price) {
        this.save.data.money -= price;
        this.save.data.unlockedCars.push(car.def.id);
        car.setLocked(false);
        this.buyPending = null;
        this.save.save();
        this.events.emit('money', { total: this.save.data.money, delta: 0 });
        this.audio.buy();
        this.progress.addXp(50);
        this.progress.unlock('first_car');
        this.events.emit('toast', { text: `Kupiono: ${car.def.name}! 🎉`, kind: 'good' });
        this.enterCar(car, true);
      }
      return;
    }
    if (this.save.data.money < price) {
      this.events.emit('toast', { text: `${car.def.name}: brakuje ${price - this.save.data.money} monet. Zbieraj monety! 🪙`, kind: 'bad' });
      return;
    }
    this.buyPending = { id: car.def.id, until: now + 4 };
    this.events.emit('toast', { text: `Kupić ${car.def.name} za ${price} 🪙? Naciśnij E jeszcze raz.`, kind: 'info' });
  }

  private toggleNavKey(): void {
    if (this.nav.active) {
      this.nav.cancel();
      this.hud.toast('GPS wyłączony', 'info');
      return;
    }
    const next = this.missions.nextMission();
    const t = next ? this.missionTarget(next) : null;
    if (t) this.startNav(t);
    else this.hud.toast('Otwórz mapę (M) i wybierz cel.', 'info');
  }

  private returnToGarage(): void {
    this.race.cancel();
    const g = this.city.anchor('garage');
    if (!g) return;
    if (this.inCar) {
      const idx = CARS.findIndex((c) => c.id === this.inCar!.def.id);
      const slot = g.slots[idx] ?? g.slots[0];
      this.inCar.teleport(slot.x, slot.z, slot.rot);
      this.rig.snap(slot.x, slot.z, slot.rot);
    } else {
      this.player.teleport(this.garagePos.x + Math.sin(this.garagePos.rot) * 2.5, this.garagePos.z + Math.cos(this.garagePos.rot) * 2.5, this.garagePos.rot + Math.PI);
      this.rig.snap(this.player.x, this.player.z, this.player.yaw);
    }
    this.events.emit('toast', { text: 'Wróciliśmy do garażu 🏠', kind: 'info' });
  }

  // ------------------------------------------------------------------ PĘTLA
  private frame(): void {
    const dt = Math.min(0.05, this.engine.getDeltaTime() / 1000 || 0.016);
    this.t += dt;
    if (this.state === 'menu') {
      if (this.settings.open && this.input.wasPressed('escape')) this.settings.toggle(false);
      this.menuCamera(dt);
    }
    else if (this.state === 'play') this.update(dt);
    this.updateSceneBits(dt);
    this.scene.render();
    this.input.endFrame();
    this.tickFps(dt);
  }

  private fpsAcc = 0;
  private fpsFrames = 0;
  private fpsWorst = 0;
  private fpsEl: HTMLElement | null = null;

  /** opcjonalny licznik FPS: średnia z 0,5 s + najgorsza klatka (ms) */
  private tickFps(dt: number): void {
    const on = this.save.data.settings.showFps;
    this.fpsEl ??= document.getElementById('fps');
    const el = this.fpsEl;
    if (!el) return;
    if (!on) {
      if (!el.classList.contains('hidden')) el.classList.add('hidden');
      return;
    }
    el.classList.remove('hidden');
    const ms = this.engine.getDeltaTime();
    this.fpsAcc += ms;
    this.fpsFrames++;
    this.fpsWorst = Math.max(this.fpsWorst, ms);
    void dt;
    if (this.fpsAcc >= 500) {
      const fps = (this.fpsFrames * 1000) / this.fpsAcc;
      el.textContent = `${fps.toFixed(0)} FPS\n${(this.fpsAcc / this.fpsFrames).toFixed(1)} ms (max ${this.fpsWorst.toFixed(0)})`;
      this.fpsAcc = this.fpsFrames = this.fpsWorst = 0;
    }
  }

  private menuCamera(dt: number): void {
    const a = this.t * 0.12;
    const cam = this.rig.camera;
    const cx = this.garagePos.x,
      cz = this.garagePos.z + 10;
    cam.position.set(cx + Math.cos(a) * 55, 24, cz + Math.sin(a) * 55);
    cam.setTarget(new Vector3(cx, 4, cz));
    this.sky.follow(cx, cz, dt, this.t);
  }

  private updateSceneBits(dt: number): void {
    // sygnalizacja
    const p = this.t % 20;
    const g = new Color3(0.15, 1, 0.3),
      y = new Color3(1, 0.8, 0.1),
      r = new Color3(1, 0.15, 0.1);
    this.mats.tlNS.emissiveColor = p < 8 ? g : p < 10 ? y : r;
    this.mats.tlEW.emissiveColor = p < 10 ? r : p < 18 ? g : y;
    this.fx.update(dt);
  }

  private update(dt: number): void {
    const inp = this.input;
    // --- klawisze
    if (inp.wasPressed('escape')) {
      if (this.settings.open) this.settings.toggle(false);
      else if (this.mapOpen) this.toggleMap(false);
      else if (this.ws.ui.open && !this.dialog.open && this.t - this.ws.lastDialogClose > 0.15) {
        if (!this.ws.ui.busy) this.ws.close();
      }
      else if (!this.dialog.open && !this.ws.active && this.t - this.ws.lastDialogClose > 0.15) this.setPaused(!this.paused);
    }
    if (!this.paused && !this.dialog.open && !this.settings.open && !this.ws.active) {
      if (inp.wasPressed('m')) this.toggleMap();
    }
    const ui = this.uiOpen;
    if (!ui) {
      if (inp.wasPressed('e')) this.interact();
      if (inp.wasPressed('r')) this.returnToGarage();
      if (inp.wasPressed('g')) this.toggleNavKey();
      if (!this.inCar && inp.wasPressed('space') && this.player.jump()) this.audio.click();
      if (inp.wasPressed('c')) this.hud.toast('📷 ' + this.rig.cycleView(!!this.inCar), 'info');
    }

    // --- fizyka (stały krok)
    if (!ui) {
      this.acc += dt;
      let n = 0;
      const drive = {
        throttle: inp.axis(['s', 'arrowdown'], ['w', 'arrowup']),
        steer: inp.axis(['a', 'arrowleft'], ['d', 'arrowright']),
        handbrake: inp.isDown('space'),
      };
      while (this.acc >= STEP && n < 5) {
        if (!this.inCar) this.player.preStep(inp, STEP, false);
        for (const c of this.cars) c.preStep(c === this.inCar ? drive : null, STEP);
        this.phys.step();
        if (!this.inCar) this.player.postStep();
        for (const c of this.cars) c.postStep();
        this.acc -= STEP;
        n++;
      }
      if (n === 5) this.acc = 0;
    }
    const alpha = ui ? 1 : this.acc / STEP;
    const running = inp.isDown('shift') && this.player.realSpeed() > 4.5;
    this.player.render(alpha, dt, running);
    for (const c of this.cars) c.render(alpha, dt);
    this.ws.update(dt, this.t);
    this.race.update(dt, this.t);

    // --- cel kamery
    const car = this.inCar;
    const tx = car ? car.model.root.position.x : this.player.model.root.position.x;
    const tz = car ? car.model.root.position.z : this.player.model.root.position.z;
    const tyaw = car ? car.model.root.rotation.y : this.player.model.root.rotation.y;
    const spd = car ? car.speed : this.player.realSpeed();
    if (this.freeCam) {
      this.rig.camera.position.copyFrom(this.freeCam.p);
      this.rig.camera.setTarget(this.freeCam.t);
    } else if (!ui || this.state === 'play') this.rig.update(dt, inp, { x: tx, z: tz, yaw: tyaw, speed: spd, maxSpeed: car ? car.def.maxSpeed : 8, y: car ? 0.12 : this.player.visY }, !!car);
    this.sky.follow(tx, tz, dt, this.t);
    this.updateGps(dt, tx, tz, car ? car.yaw : this.player.yaw, !!car);

    // --- uszkodzenia
    for (const c of this.cars) {
      if (c.hit) {
        const h = c.hit;
        c.hit = null;
        this.onCarHit(c, h);
      }
    }

    // --- audio / efekty jazdy
    if (car && !ui) {
      this.audio.setEngine(true, Math.abs(car.speed) / car.stats().maxSpeed, Math.abs(inp.axis(['s', 'arrowdown'], ['w', 'arrowup'])));
      this.audio.setSkid(car.drifting ? Math.min(1, Math.abs(car.latSpeed) / 6) : 0);
      if (car.drifting || (inp.isDown('space') && Math.abs(car.speed) > 7)) {
        this.skidT -= dt;
        if (this.skidT <= 0) {
          this.skidT = 0.045;
          for (const sx of [-1, 1]) {
            const p = car.local(sx * car.def.width * 0.42, -car.def.length * 0.3);
            this.fx.skid(p.x, p.z, car.yaw + Math.atan2(car.latSpeed, Math.max(1, Math.abs(car.speed))) * 0.5, sx > 0);
          }
        }
      }
      if (car.lastImpact > 0) {
        this.audio.bump(car.lastImpact);
        this.rig.bump(Math.min(1, car.lastImpact / 18));
        car.lastImpact = 0;
      }
      this.save.data.stats.meters += Math.abs(car.speed) * dt;
      this.progress.drive(Math.abs(car.speed) * dt);
    } else {
      this.audio.setEngine(false, 0, 0);
      this.audio.setSkid(0);
    }

    // --- monety
    this.coins.update(dt, tx, tz);
    for (const c of this.coins.collect(tx, tz, car ? 3.4 : 2.3)) {
      this.save.data.money += c.v;
      this.save.data.coinsTaken.push(c.id);
      this.save.data.stats.coins++;
      this.progress.addXp(1);
      this.events.emit('money', { total: this.save.data.money, delta: c.v });
      this.audio.coin(c.v >= 5);
      this.fx.pop(c.x, 1.2, c.z, c.v >= 5);
      this.save.markDirty();
      this.hud.setCoinsLeft(this.coins.remaining);
    }

    this.flushLevelUp();
    this.blockCheck -= dt;
    if (this.blockCheck <= 0) {
      this.blockCheck = 0.5;
      const bi = WORLD.blockCenters.findIndex((c) => Math.abs(tx - c) < WORLD.blockSize / 2);
      const bj = WORLD.blockCenters.findIndex((c) => Math.abs(tz - c) < WORLD.blockSize / 2);
      if (bi >= 0 && bj >= 0 && this.progress.visit(bi, bj)) this.hud.toast('🧭 Nowa dzielnica odkryta! +5 XP', 'info');
    }
    this.updateHud(dt, car, tx, tz, spd);
    this.npcs.update(this.t, this.missions.nextMission()?.id ?? null, new Set(MISSIONS.filter((m) => this.missions.isDone(m.id)).map((m) => m.id)));

    // --- zapis
    this.saveTimer += dt;
    if (this.saveTimer > 3) {
      this.saveTimer = 0;
      this.persist(false);
    }
    this.save.tick(dt);
  }

  private onCarHit(car: Car, h: ImpactResult): void {
    const power = Math.min(1, h.dv / 14);
    // punkt uderzenia: przed/za/obok auta
    const off = { front: [0, car.def.length / 2], rear: [0, -car.def.length / 2], left: [-car.def.width / 2, 0], right: [car.def.width / 2, 0] }[h.zone];
    const p = car.local(off[0], off[1]);
    this.fx.crash(p.x, 0.7, p.z, power);
    this.audio.crash(h.severity === 'scratch' ? 0.1 : power);
    this.rig.bump(Math.min(1, 0.15 + power));
    if (h.points > 0) {
      this.progress.damaged();
      this.hud.floatText(`-${h.points} 🔧`);
      if (h.severity === 'strong') this.hud.toast(`Auć! Mocne uderzenie. Sprawność: ${car.hp}%`, 'bad');
      else if (car.hp <= 25 && car.hp > 0) this.hud.toast('Auto jest mocno uszkodzone! Zjedź do warsztatu 🔧', 'bad');
    }
    if (car.hp === 0) this.hud.toast('Auto potrzebuje pomocy drogowej! Otwórz menu (Esc) i wezwij lawetę 🚚', 'bad');
    this.save.markDirty();
  }

  private refreshLevel(): void {
    const l = levelOf(this.save.data.xp);
    $('lvlVal').textContent = String(l.level);
    ($('lvlBar').firstElementChild as HTMLElement).style.width = `${Math.round((l.cur / l.next) * 100)}%`;
  }

  /** czy na ekranie jest okno, które nie powinno być zasłonięte oknem awansu */
  private blockingOverlay(): boolean {
    return !$('raceRes').classList.contains('hidden') || this.dialog.open || this.ws.ui.open || !!this.ws.active || this.paused || this.settings.open || this.mapOpen || this.race.active;
  }

  /** awans czeka w kolejce, dopóki nie zamkniesz okna wyniku wyścigu / quizu / warsztatu */
  private flushLevelUp(): void {
    if (!this.pendingLevels.length || this.blockingOverlay() || !$('levelUp').classList.contains('hidden')) return;
    this.showLevelUp(this.pendingLevels.shift()!);
  }

  private showLevelUp(level: number): void {
    $('luNum').textContent = String(level);
    $('levelUp').classList.remove('hidden');
    this.audio.fanfare();
    this.input.clear();
    $('luOk').onclick = () => {
      $('levelUp').classList.add('hidden');
      ($('game') as HTMLCanvasElement).focus();
    };
  }

  private fillAchievements(): void {
    $('achGrid').innerHTML = ACHIEVEMENTS.map((a) => {
      const on = this.progress.has(a.id);
      return `<div class="ach ${on ? 'on' : ''}" title="${a.desc}"><span>${on ? a.icon : '🔒'}</span><b>${a.name}</b><small>${a.desc}</small></div>`;
    }).join('');
  }

  private persist(force: boolean): void {
    if (this.state !== 'play') return;
    const d = this.save.data;
    const car = this.inCar;
    d.player = { x: car ? car.x : this.player.x, z: car ? car.z : this.player.z, yaw: car ? car.yaw : this.player.yaw };
    d.inCar = car ? car.def.id : null;
    for (const c of this.cars) d.carPos[c.def.id] = { x: c.x, z: c.z, yaw: c.yaw };
    this.save.markDirty();
    if (force) this.save.save();
  }

  private updateHud(dt: number, car: Car | null, x: number, z: number, spd: number): void {
    const hud = this.hud;
    const max = car ? car.stats().maxSpeed : 8;
    hud.setSpeed(Math.abs(spd) * 3.6, Math.abs(spd) / max, !!car);
    hud.setStreet(streetAt(x, z));
    if (car) {
      const pf = car.stats().perf;
      hud.setCarHp(car.hp, pf.label, pf.color);
    } else hud.setCarHp(null);

    // podpowiedzi
    let prompt: string | null = null;
    if (!this.uiOpen) {
      const rs = car ? this.race.nearStart(car.x, car.z) : null;
      if (rs) {
        const b = this.race.best(rs.id);
        prompt = `<kbd>E</kbd> ${rs.icon} Start wyścigu: ${rs.name}${b ? ` (rekord ${b.best.toFixed(1)} s)` : ''}`;
      } else if (car && this.ws.canEnter(car.x, car.z, true)) prompt = '<kbd>E</kbd> 🔧 Warsztat KUBA GARAGE';
      else if (car) {
        prompt = Math.abs(car.speed) < 6 ? '<kbd>E</kbd> wysiądź' : null;
      } else {
        let bd = 4.6,
          bc: Car | null = null;
        for (const c of this.cars) {
          const d = Math.hypot(c.x - x, c.z - z);
          if (d < bd) {
            bd = d;
            bc = c;
          }
        }
        const npc = this.npcs.nearest(x, z, 4.6);
        const nd = npc ? Math.hypot(npc.x - x, npc.z - z) : 99;
        if (!bc && this.ws.canEnter(x, z, false)) prompt = '<kbd>E</kbd> 🔧 Porozmawiaj z mechanikiem Maxem';
        else if (npc && nd < bd) prompt = `<kbd>E</kbd> porozmawiaj: ${npc.def.npc.name} ${npc.def.icon}`;
        else if (bc) prompt = bc.locked ? `🔒 ${bc.def.name} – <kbd>E</kbd> kup za ${bc.def.price} 🪙` : `<kbd>E</kbd> wsiądź: ${bc.def.name}`;
      }
    }
    hud.prompt(prompt);

    // cel
    this.objTimer -= dt;
    if (this.objTimer <= 0) {
      this.objTimer = 0.25;
      const next = this.missions.nextMission();
      if (!this.save.data.flags.enteredCar) {
        hud.setObjective('🚗 Podejdź do <b>żółtego auta</b> w garażu i naciśnij <kbd>E</kbd>');
      } else if (next) {
        const n = this.npcs.list.find((q) => q.def.id === next.id);
        const dist = n ? Math.round(Math.hypot(n.x - x, n.z - z)) : 0;
        hud.setObjective(`${next.icon} Misja: <b>${next.title}</b> – ${n?.def.npc.name} (${dist} m)`);
      } else {
        hud.setObjective('🏆 Wszystkie misje ukończone! Zbieraj monety i kup nowe auta.');
      }
    }

    // mapa
    const markers = this.collectMarkers();
    const nt = this.nav.target;
    const st: MapState = { x, z, yaw: car ? car.yaw : this.player.yaw, markers, coins: this.coins.list, route: this.nav.remainingPath(), target: this.race.nextTarget() ?? (nt ? { x: nt.x, z: nt.z, icon: nt.icon } : null) };
    const camYaw = this.rig.heading;
    st.yaw = this.mapOpen ? 0 : camYaw;
    if (this.mapOpen) {
      st.yaw = car ? car.yaw : this.player.yaw;
      this.map.drawBig(st, this.t);
    } else this.map.drawMini(st, this.t);
  }

  private collectMarkers(): MapMarker[] {
    const out: MapMarker[] = [];
    for (const r of RACES) out.push({ id: 'race:' + r.id, kind: 'race', x: r.pts[0][0], z: r.pts[0][1], icon: r.icon, color: r.color, important: true, label: 'Wyścig: ' + r.name });
    if (this.ws.site.ok) out.push({ id: 'workshop:main', kind: 'workshop', x: this.ws.site.door.x, z: this.ws.site.door.z, icon: '🔧', color: '#ff7b00', important: true, label: 'KUBA GARAGE – warsztat' });
    const next = this.missions.nextMission();
    for (const n of this.npcs.list) {
      out.push({ id: 'mission:' + n.def.id, kind: 'mission', x: n.x, z: n.z, icon: n.def.icon, color: n.def.color, important: true, pulse: next?.id === n.def.id, label: n.def.title });
    }
    const g = this.city.anchor('garage');
    if (g) out.push({ id: 'garage:main', kind: 'garage', x: g.door.x, z: g.door.z, icon: '🏠', color: '#ffb703', important: true, label: 'Garaż' });
    for (const c of this.cars) out.push({ id: c === this.inCar ? undefined : 'car:' + c.def.id, kind: 'car', x: c.x, z: c.z, icon: c === this.inCar ? '' : '🚗', color: c.def.body, label: c === this.inCar ? undefined : c.def.name });
    return out.filter((m) => m.icon);
  }

  // ------------------------------------------------------------------ DEBUG
  debug = {
    tp: (x: number, z: number, yaw?: number) => {
      if (this.inCar) this.inCar.teleport(x, z, yaw ?? this.inCar.yaw);
      else this.player.teleport(x, z, yaw ?? this.player.yaw);
      this.rig.snap(x, z, yaw ?? (this.inCar ? this.inCar.yaw : this.player.yaw));
    },
    begin: () => this.begin(),
    races: RACES,
    freeCam: (p: number[] | null, t?: number[]) => {
      this.freeCam = p && t ? { p: new Vector3(p[0], p[1], p[2]), t: new Vector3(t[0], t[1], t[2]) } : null;
    },
    enter: (i: number) => this.enterCar(this.cars[i], true),
    info: () => ({ state: this.state, inCar: this.inCar?.def.id, x: this.inCar?.x ?? this.player.x, z: this.inCar?.z ?? this.player.z, speed: this.inCar?.speed ?? this.player.realSpeed(), money: this.save.data.money, coins: this.coins.remaining }),
    game: this,
  };
}

void getCar;
