import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { Engine } from '@babylonjs/core/Engines/engine';
import { Scene } from '@babylonjs/core/scene';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { CYCLE, DAY_START, FIXED_DAY } from '../config/time';
import { Geo } from '../gfx/geo';
import { dayLook, phaseOf } from '../world/daynight';
import { AutoQuality, detectDevice, initialLevel, profileFor, type Quality, type QualitySetting } from './quality';
import { CARS, getCar } from '../config/cars';
import { defaultMods } from '../config/tuning';
import type { ImpactResult } from '../entities/carDamage';
import { MISSIONS, type MissionDef } from '../config/missions';
import { getLevel, type Subject } from '../config/difficulty';
import { ActivityManager } from '../activities/manager';
import type { ActivityHost, Result, Target } from '../activities/base';
import { ACTIVITIES, type ActivityDef, type ActivityId } from '../config/activities';
import { itemKey, type LookItem } from '../config/shop';
import { TaskPanel } from '../ui/taskPanel';
import { ShopUI } from '../ui/shop';
import { DAILY_BONUS, checkDay, dayKey, trackDaily, type DailyKind } from './daily';
import { activityDayFactor, countsFor, effectiveLevel, knowledgeFactor, STREET_CAP, streetGain } from '../missions/rules';
import { greet } from './greet';
import { RACES } from '../config/races';
import { Navigation, type NavInfo, type NavPos, type NavTarget } from '../nav/navigation';
import { NavGrid } from '../nav/navGrid';
import { RouteView } from '../nav/routeView';
import { snapToRoad } from '../nav/roadGraph';
import { GpsPanel } from '../ui/gpsPanel';
import { TouchControls } from '../ui/touch';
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
import { Destructibles } from '../world/destructibles';
import { LookUI } from '../ui/look';
import { Coins } from '../world/coins';
import { Effects } from '../world/effects';
import { MissionNpcs } from '../world/npcs';
import { WorkshopSite, buildTowTruck } from '../world/workshop';
import { WorkshopUI } from '../ui/workshop';
import { WorkshopFlow } from './workshopFlow';
import type { Vehicle } from '../traffic/avoid';
import { signal } from '../traffic/lanes';
import { Traffic, trafficCounts } from '../traffic/traffic';
import { RaceFlow } from './raceFlow';
import { ACHIEVEMENTS, Progress, levelOf } from './progress';
import { WORLD } from '../config/world';
import { Sky } from '../world/sky';
import { AudioManager } from './audio';
import { makeRng } from './rng';
import { Speech } from './speech';
import { GENERATORS } from '../missions/generators';
import { GPS_VOICE_ON } from './speechText';
import { SettingsUI } from '../ui/settings';
import { Emitter, type GameEvents } from './events';
import { Input } from './input';
import { profileKey, SaveSystem, type ProfileId } from './save';
import { wordId } from '../missions/language';
import { noteAnswer } from '../missions/learning';
import { describe, downloadSave, importSave, managePin, renderProfiles, unlockProfile } from '../ui/profiles';
import type { SaveAction } from '../ui/settings';

const STEP = 1 / 60;
const $ = (id: string) => document.getElementById(id)!;
const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

type State = 'loading' | 'menu' | 'play';

/** uchylenie drzwi w czasie animacji wsiadania/wysiadania (k: 0..1) */
const doorOpen = (k: number) => Math.max(0, Math.min(1, Math.min(k / 0.2, (1 - k) / 0.2)));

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
  destruct!: Destructibles;
  traffic!: Traffic;
  private tasks!: ActivityManager;
  private shop!: ShopUI;
  private meterAcc = 0;
  /** kierunek postaci ustawiony dla przymierzalni */
  private lookYaw = 0;
  private lookDist = 3.4;
  /** ruch wyłączony na czas wyścigu */
  private trafficOn = true;
  /** pierwsze zaludnienie miasta (wtedy auta mogą pojawić się też blisko) */
  private trafficSeeded = false;
  private lookUi!: LookUI;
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
  routeView!: RouteView;
  private gpsPanel!: GpsPanel;
  touch!: TouchControls;
  /** ostatni stan nawigacji (dla testów i panelu) */
  gpsInfo: NavInfo | null = null;

  state: State = 'loading';
  inCar: Car | null = null;
  /** pora dnia w sekundach cyklu (30 min) */
  dayTime = DAY_START;
  /** aktualny poziom grafiki (po rozstrzygnięciu „automatycznej”) */
  quality: Quality = 'high';
  private autoQ: AutoQuality | null = null;
  /** ruchome obiekty rzucające cień (auta, postać) */
  private casters: AbstractMesh[] = [];
  private casterAt = { x: Infinity, z: Infinity };
  private playerBlob: Mesh | null = null;
  private lodTimer = 0;
  private phaseId = '';
  private staleTab = false;
  private writeWarned = false;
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
    return !!document.getElementById('levelUp') && !document.getElementById('levelUp')!.classList.contains('hidden') || this.dialog.open || this.mapOpen || this.paused || this.settings.open || !!this.lookUi?.open || !!this.shop?.open || !!this.ws?.active || !!this.race?.locked || !!this.player?.animating;
  }

  // ------------------------------------------------------------------ INIT
  async init(canvas: HTMLCanvasElement): Promise<void> {
    this.watchSave();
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
    this.touch = new TouchControls(this.input, canvas as HTMLCanvasElement, () => {
      // na telefonie zamiast „❓” wygodniejsze jest „☰” (menu z pauzą i pomocą)
      $('bHelp').textContent = '☰';
      $('bHelp').title = 'Menu';
    });
    canvas.focus();

    await setLoad(15, 'Fizyka…');
    await this.phys.init();

    await setLoad(30, 'Niebo i światło…');
    this.sky = new Sky(this.scene, this.save.data.settings.shadows);

    await setLoad(45, 'Budujemy miasto…');
    this.city = new City(this.scene, this.mats, this.phys);
    this.city.build();
    this.dayTime = this.save.data.timeOfDay;
    this.destruct = new Destructibles(this.city.breakables, this.city.props, this.phys);
    this.destruct.load(this.save.data.fallen);

    await setLoad(70, 'Monety, samochody i ludzie…');
    this.fx = new Effects(this.scene);
    this.destruct.onBreak = (x, z, kind) => {
      this.fx.crash(x, kind === 'bin' ? 0.8 : 1.2, z, kind === 'lamp' ? 0.5 : 0.25);
      this.audio.crash(kind === 'lamp' ? 0.5 : 0.2);
      if (kind === 'lamp' && !this.save.data.flags.lampHint) {
        this.save.data.flags.lampHint = true;
        this.hud.toast('Ups, latarnia! Możesz ją naprawić w menu: „Napraw miasto” 🔧', 'info');
      }
    };
    this.coins = new Coins(this.scene, this.mats, this.city.coins, new Set(this.save.data.coinsTaken), this.phys);
    this.setupCars();
    this.setupPlayer();
    this.rig = new CameraRig(this.scene, this.phys);
    // jeden krok, żeby zapytania „czy tu jest wolno” widziały już budynki i ławki
    this.phys.step();
    this.npcs = new MissionNpcs(this.scene, this.mats, this.city, this.phys);
    this.traffic = new Traffic(this.scene, this.mats, this.phys);
    this.traffic.onHonk = (x, z) => {
      const d = Math.hypot(x - this.focusPos().x, z - this.focusPos().z);
      if (d > 40) return;
      this.audio.horn(1 - d / 50);
      if (!this.save.data.flags.hornHint) {
        this.save.data.flags.hornHint = true;
        this.hud.toast('📯 Auto chce przejechać. Cofnij trochę albo je objedź 🙂', 'info');
      }
    };
    for (const m of this.traffic.casters()) this.registerCaster(m);
    const castPlayer = (root: TransformNode) => {
      for (const m of root.getChildMeshes()) this.registerCaster(m as Mesh);
    };
    castPlayer(this.player.model.root);
    this.player.onRebuild = (root) => {
      castPlayer(root);
      this.refreshCasters(undefined, undefined, true);
    };
    this.playerBlob = new Geo().decal(1.0, 1.0).toMesh('player_blob', this.scene, this.mats.blobRound, { receive: false })!;
    this.playerBlob.unfreezeWorldMatrix();
    this.playerBlob.doNotSyncBoundingInfo = false;

    await setLoad(85, 'Interfejs…');
    this.setupPipeline();
    this.speech = new Speech(this.save, {
      duck: (on) => this.audio.duck(on),
      toast: (t, k) => this.hud.toast(t, k),
      soundOn: () => this.audio.sound,
    });
    this.dialog = new DialogUI(this.audio, this.missions, this.speech);
    this.dialog.personalize = (text) => greet(text, this.save.profile);
    this.race = new RaceFlow(this);
    this.ws = new WorkshopFlow(this, new WorkshopSite(this.scene, this.mats, this.city, this.phys), new WorkshopUI(this.audio), buildTowTruck(this.scene, this.mats));
    this.settings = new SettingsUI(this.save, this.speech, this.audio, {
      onGraphics: (q) => this.applyGraphics(q),
      onGps: () => this.applyGpsSettings(),
      onTraffic: () => this.applyTraffic(true),
      onChange: () => this.syncButtons(),
      onSaveAction: (a) => void this.saveAction(a),
    });
    this.map = new MapRenderer(this.city.map);
    this.routeView = new RouteView(this.scene, (x, z) => this.phys.groundAt(x, z, 0.6, true));
    this.nav = new Navigation(new NavGrid(this.phys.obstacles), this.routeView);
    // GPS ma najniższy priorytet: czeka, aż lektor skończy (albo odpuszcza), i nie urywa własnego zdania
    this.nav.onSay = (t) => void this.speech.speak(t, 'pl', { priority: 'gps', owner: 'gps', queue: true });
    this.nav.canSpeak = () => !this.dialog.open && !this.ws.active;
    this.nav.onArrive = (t) => this.onArrive(t);
    this.gpsPanel = new GpsPanel(
      () => {
        this.cancelNav();
        ($('game') as HTMLCanvasElement).focus();
      },
      () => {
        const st = this.save.data.settings;
        st.gpsVoice = !st.gpsVoice;
        this.applyGpsSettings();
        if (st.gpsVoice) void this.speech.speak(GPS_VOICE_ON, 'pl', { force: true });
        else this.speech.stop('gps');
        this.save.markDirty();
        ($('game') as HTMLCanvasElement).focus();
      },
    );
    this.applyGpsSettings();
    this.tasks = new ActivityManager(this.activityHost(), new TaskPanel(), {
      navigate: (t) => this.navigateTask(t),
      finished: (id, r) => this.onTaskDone(id, r),
      changed: () => (this.objTimer = 0),
    });
    this.shop = new ShopUI({
      daily: () => (this.save.data.daily = checkDay(this.save.data.daily)),
      money: () => this.save.data.money,
      level: () => this.progress.level.level,
      owned: (id) => this.save.data.unlockedCars.includes(id),
      buyCar: (id) => {
        const car = this.cars.find((c) => c.def.id === id);
        return car ? this.buyCar(car) : false;
      },
      guideToCar: (id) => {
        const car = this.cars.find((c) => c.def.id === id);
        if (car && car !== this.inCar) this.startNav({ x: car.x, z: car.z, label: car.def.name, icon: '🚗', kind: 'car', id: 'car:' + id, say: car.def.name });
      },
      openLook: () => this.openLook(),
      guideToWorkshop: () => {
        const s = this.ws.site;
        if (s.ok) this.startNav({ x: s.door.x, z: s.door.z, label: 'Warsztat', icon: '🔧', kind: 'workshop', id: 'workshop:main', say: 'warsztat' });
      },
    });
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
    // okno awansu pokazuje pętla gry (w tej samej klatce otworzy się wcześniej np. okno wyniku zadania)
    this.progress.onLevelUp = (lv) => this.pendingLevels.push(lv);
    this.progress.onAchievement = (a) => this.hud.toast(`🏆 Osiągnięcie: ${a.icon} ${a.name}!`, 'good');
    this.refreshLevel();
    // do wyzwań dnia liczą się tylko odpowiedzi dobre za pierwszym razem i lekcje zrobione co najmniej w połowie dobrze
    this.dialog.onAnswer = (correct, wrongs) => {
      if (correct && wrongs === 0) this.daily('answers');
    };
    this.events.on('missionDone', ({ id, xp, firstTry, total }) => {
      if (firstTry * 2 >= total) this.daily('missions');
      this.progress.missionDone(id, xp);
      this.hud.toast(`Misja ukończona: ${MISSIONS.find((m) => m.id === id)?.title}!`, 'good');
    });
    this.events.on('learnDone', ({ xp }) => this.progress.addXp(xp));

    await setLoad(100, 'Gotowe!');
    $('loading').classList.add('hidden');
    this.state = 'menu';
    this.showStart();
    this.engine.runRenderLoop(() => this.frame());
    window.addEventListener('resize', () => this.engine.resize());
    window.addEventListener('beforeunload', () => this.persist(true));
    window.addEventListener('pagehide', () => this.persist(true));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.persist(true);
      else if (this.staleTab) location.reload();
    });
  }

  /** zapisy z innej karty i błędy zapisu – od samego początku, także w czasie ładowania */
  private watchSave(): void {
    this.save.onConflict = () => this.showSaveWarning();
    this.save.onWriteError = () => {
      if (this.writeWarned) return;
      this.writeWarned = true;
      this.hud.toast('Nie udało się zapisać gry – w przeglądarce brakuje miejsca. Wyeksportuj zapis do pliku (Ustawienia).', 'bad');
    };
    $('saveReload').onclick = () => location.reload();
    // ta sama gra w drugiej karcie: nie nadpisujemy nowszego zapisu starszym
    window.addEventListener('storage', (e) => {
      if (e.key === profileKey(this.save.profile) && e.newValue && this.save.isStale()) this.showSaveWarning();
    });
  }

  private showSaveWarning(): void {
    this.save.frozen = true;
    this.staleTab = true;
    $('saveWarn').classList.remove('hidden');
  }

  /**
   * Cztery ustawienia grafiki: Automatyczna (dobiera poziom i rozdzielczość do urządzenia),
   * Niska (bez cieni i efektów, mniej pikseli), Średnia, Wysoka.
   */
  applyGraphics(q: QualitySetting): void {
    this.save.data.settings.graphics = q;
    const dpr = window.devicePixelRatio || 1;
    if (q === 'auto') {
      this.autoQ ??= new AutoQuality(this.save.data.settings.autoGraphics || initialLevel(detectDevice()), dpr);
      this.applyQuality(this.autoQ.level, this.autoQ.scale);
    } else {
      this.autoQ = null;
      this.applyQuality(q, profileFor(q, dpr).maxScale);
    }
    this.save.markDirty();
  }

  private applyQuality(q: Quality, scale: number): void {
    this.quality = q;
    const cfg = profileFor(q, window.devicePixelRatio || 1);
    this.engine.setHardwareScalingLevel(1 / scale);
    const p = this.pipe;
    if (p) {
      p.bloomEnabled = cfg.bloom;
      p.bloomScale = cfg.bloomScale;
      p.bloomKernel = cfg.bloomKernel;
      p.fxaaEnabled = cfg.fxaa;
      p.imageProcessing.vignetteEnabled = cfg.vignette;
    }
    const sm = this.sky.shadows.getShadowMap();
    const shadowsOn = this.save.data.settings.shadows && cfg.shadows;
    if (sm) {
      sm.refreshRate = cfg.shadowEvery;
      if (shadowsOn && sm.getSize().width !== cfg.shadowSize) sm.resize(cfg.shadowSize);
    }
    this.sky.sun.shadowEnabled = shadowsOn;
    this.fx.quality = cfg.fx;
    this.refreshCasters(undefined, undefined, true);
    this.lodTimer = 0;
    this.applyTraffic();
  }

  /** miejsce, wokół którego żyje miasto: auto gracza albo sam gracz */
  private focusPos(): { x: number; z: number } {
    return this.inCar ? { x: this.inCar.x, z: this.inCar.z } : { x: this.player.x, z: this.player.z };
  }

  /** auta gracza (także stojące) – przeszkody dla ruchu i pieszych */
  private playerVehicles(): Vehicle[] {
    return this.cars.map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, halfL: c.def.length / 2, halfW: c.def.width / 2 }));
  }

  /** liczba aut i przechodniów wg ustawień i jakości grafiki; w czasie wyścigu ulice są puste */
  applyTraffic(near = false): void {
    if (!this.traffic || !this.player) return;
    const n = trafficCounts(this.trafficOn ? this.save.data.settings.traffic : 'off', this.quality);
    this.traffic.setCounts(n, this.focusPos(), this.playerVehicles(), near || !this.trafficSeeded);
    if (n.cars) this.trafficSeeded = true;
  }

  pipe: DefaultRenderingPipeline | null = null;

  private setupPipeline(): void {
    const p = new DefaultRenderingPipeline('pipe', true, this.scene, [this.rig.camera]);
    this.pipe = p;
    p.fxaaEnabled = true;
    p.bloomEnabled = true;
    p.bloomThreshold = 0.95;
    p.bloomWeight = 0.16;
    p.bloomKernel = 48;
    p.bloomScale = 0.5;
    p.imageProcessingEnabled = true;
    p.imageProcessing.contrast = 1.16;
    p.imageProcessing.exposure = 1.05;
    p.imageProcessing.vignetteEnabled = true;
    p.imageProcessing.vignetteWeight = 1.5;
    p.imageProcessing.vignetteColor.set(0.1, 0.15, 0.3, 0);
  }

  /** pora dnia → niebo, światła, okna, latarnie, reflektory */
  private applyDaylight(t: number): void {
    const look = dayLook(t, this.sky.look);
    this.sky.apply(look);
    const n = look.night;
    const m = this.mats;
    m.night = n;
    m.windowLit.emissiveColor.set(1.05 * n, 0.82 * n, 0.44 * n);
    m.lampBulb.emissiveColor.set(0.72 + 0.68 * n, 0.72 + 0.5 * n, 0.68 + 0.16 * n);
    m.lampPool.alpha = 0.62 * n;
    m.headBeam.alpha = 0.45 * n;
    // zapis ekspozycji unieważnia shadery wszystkich materiałów, więc tylko gdy naprawdę się zmieni
    const exposure = Math.round(look.exposure * 100) / 100;
    if (this.pipe && this.pipe.imageProcessing.exposure !== exposure) this.pipe.imageProcessing.exposure = exposure;
  }

  /** tylko pobliskie bryły rzucają cień (reszta i tak nie mieści się w mapie cieni) */
  private refreshCasters(x = this.casterAt.x, z = this.casterAt.z, force = false): void {
    const sm = this.sky.shadows.getShadowMap();
    if (!sm || !this.city) return;
    if (!force && Math.hypot(x - this.casterAt.x, z - this.casterAt.z) < 12) return;
    this.casterAt = { x, z };
    const r = profileFor(this.quality, 1).shadowRadius;
    const near = this.city.casterChunks
      .filter((c) => Math.hypot(Math.max(0, Math.abs(x - c.x) - c.size / 2), Math.max(0, Math.abs(z - c.z) - c.size / 2)) < r)
      .map((c) => c.mesh);
    this.casters = this.casters.filter((m) => !m.isDisposed());
    sm.renderList = [...near, ...this.casters];
  }

  /** (ponownie) rejestruje siatkę jako rzucającą cień; światła i szyby pomijamy */
  private registerCaster(m: Mesh): void {
    if (m.name.endsWith('_glow') || m.name.endsWith('_glass')) return;
    if (!this.casters.includes(m)) this.casters.push(m);
    const list = this.sky.shadows.getShadowMap()?.renderList;
    if (list && !list.includes(m)) list.push(m);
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
    this.player = new Player(this.scene, this.mats, this.phys, x, z, yaw, this.save.data.look);
    this.player.carSurfaces = () => [...this.cars.filter((c) => !c.def.tall).map((c) => ({ x: c.x, z: c.z, yaw: c.yaw, w: c.def.width, l: c.def.length })), ...(this.traffic?.carTops() ?? [])];
    this.player.postStep();
    this.casterAt = { x, z };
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
    const who = this.save.info;
    const has = this.save.hasSave() && (this.save.data.money > 0 || Object.keys(this.save.data.missions).length > 0 || this.save.data.player);
    renderProfiles($('profiles'), this.save.profile, (id) => void this.pickProfile(id));
    $('btnContinue').textContent = has ? `▶ Kontynuuj – ${who.name}` : `▶ Graj – ${who.name}`;
    $('btnNew').classList.toggle('hidden', !has);
    $('btnContinue').onclick = async () => {
      if (await unlockProfile(this.save.profile)) this.begin();
    };
    $('btnNew').onclick = async () => {
      if (!(await unlockProfile(this.save.profile))) return;
      this.newGame();
    };
  }

  /** inny gracz: zapisujemy wybór i budujemy miasto od nowa z jego zapisem */
  private async pickProfile(id: ProfileId): Promise<void> {
    if (id === this.save.profile) return;
    if (!(await unlockProfile(id))) return;
    SaveSystem.setLast(id);
    location.reload();
  }

  private newGame(): void {
    if (!confirm(`Na pewno zacząć od nowa jako ${this.save.info.name}? Obecny zapis zostanie w kopii (Ustawienia → Przywróć kopię).`)) return;
    if (!this.save.reset()) return alert('W przeglądarce brakuje miejsca na kopię, więc nie zaczynam od nowa. Najpierw wyeksportuj zapis do pliku (Ustawienia).');
    location.reload();
  }

  private async saveAction(a: SaveAction): Promise<void> {
    if (a !== 'export' && a !== 'pin' && !(await unlockProfile(this.save.profile))) return;
    if (a === 'export') {
      this.persist(true);
      downloadSave(this.save);
      this.hud.toast('Zapis wyeksportowany do pliku ⬇️', 'good');
    } else if (a === 'import') {
      this.persist(true);
      if (await importSave(this.save, (m) => alert(m))) location.reload();
    } else if (typeof a === 'object') {
      const b = this.save.backups().find((x) => x.id === a.restore);
      if (b && confirm(`Przywrócić kopię „${b.label}” (${describe(b.data)})? Obecny stan trafi do kopii „Sprzed przywrócenia”.`)) {
        if (this.save.restore(b.id)) location.reload();
        else alert('Nie udało się przywrócić kopii (brak miejsca w przeglądarce). Nic nie zmieniono.');
      }
    } else {
      const msg = await managePin(this.save.profile);
      if (msg) alert(msg);
      this.settings.refresh();
    }
  }

  private begin(): void {
    // karta wczytana wcześniej (np. otwarta w tle) ma stary stan – najpierw trzeba wczytać nowszy
    if (this.save.conflict || this.save.isStale()) return this.showSaveWarning();
    this.audio.start();
    this.audio.apply();
    $('start').classList.add('hidden');
    this.hud.show(true);
    this.state = 'play';
    this.rig.snap(this.inCar?.x ?? this.player.x, this.inCar?.z ?? this.player.z, this.inCar?.yaw ?? this.player.yaw);
    ($('game') as HTMLCanvasElement).focus();
    this.syncButtons();
    this.applyGraphics(this.save.data.settings.graphics);
    $('whoIco').textContent = this.save.info.icon;
    $('pauseWho').textContent = `${this.save.info.icon} ${this.save.info.name}`;
    if (this.save.restoredFromBackup) this.hud.toast('Główny zapis był uszkodzony – wczytano kopię.', 'bad');
    if (this.save.oldVersionCopy) this.hud.toast('📦 Jest też zapis ze starej wersji gry. Rodzic znajdzie go w Ustawieniach → Zapis gry.', 'info');
    // nawigacja z poprzedniej gry rusza dalej
    const t = this.save.data.activeNav;
    if (t && !this.nav.active) this.startNav(t);
    this.save.data.daily = checkDay(this.save.data.daily);
    // przerwane zadanie w mieście wraca tam, gdzie było
    const task = this.save.data.task;
    if (task && !this.tasks.active) this.tasks.restore(task.id, task.data);
  }

  private syncButtons(): void {
    this.audio.sound = this.save.data.settings.sound;
    this.audio.music = this.save.data.settings.music;
    this.audio.apply();
    const off = { Sound: !this.audio.sound, Music: !this.audio.music || !this.audio.sound };
    for (const [k, v] of Object.entries(off)) {
      $('b' + k).classList.toggle('off', v);
      $('p' + k).classList.toggle('off', v);
    }
  }

  private bindUi(): void {
    $('bMap').onclick = () => this.toggleMap();
    $('mapClose').onclick = () => this.toggleMap(false);
    $('bHelp').onclick = () => this.setPaused(true);
    $('pResume').onclick = () => this.setPaused(false);
    $('pSave').onclick = () => {
      if (this.persist(true)) this.hud.toast('Gra zapisana! 💾', 'good');
      else this.hud.toast('Nie udało się zapisać gry.', 'bad');
    };
    $('pExit').onclick = () => {
      if (!this.persist(true) && !this.save.conflict && !confirm('Nie udało się zapisać gry (brak miejsca w przeglądarce). Wyjść mimo to?')) return;
      this.save.frozen = true;
      SaveSystem.lockAll();
      location.reload();
    };
    $('pNew').onclick = () => this.newGame();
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
    for (const id of ['bMap', 'bShop', 'bSound', 'bMusic', 'bHelp']) $(id).addEventListener('click', () => ($('game') as HTMLCanvasElement).focus());
    this.dialog.onClose = () => {
      ($('game') as HTMLCanvasElement).focus();
      this.ws.onDialogClosed(this.t);
    };
    $('pTow').onclick = () => {
      this.setPaused(false);
      this.ws.startTow();
    };
    this.lookUi = new LookUI({
      look: () => this.save.data.look,
      owned: () => this.save.data.owned,
      money: () => this.save.data.money,
      buy: (item) => this.buyItem(item),
      apply: (look) => {
        this.save.data.look = look;
        this.player.setLook(look);
        this.save.markDirty();
      },
      // plecak czy pelerynę widać dopiero od tyłu
      preview: (look, back) => {
        this.player.setLook(look);
        if (this.inCar) return;
        this.player.face(this.lookYaw + (back ? Math.PI : 0));
        if (this.freeCam) this.aimLook(); // okno mogło urosnąć o pasek z zakupem
      },
    });
    this.lookUi.onClose = () => {
      this.freeCam = null;
      this.rig.snap(this.inCar?.x ?? this.player.x, this.inCar?.z ?? this.player.z, this.inCar?.yaw ?? this.player.yaw);
      if (this.paused) $('pause').classList.remove('hidden');
    };
    $('pLook').onclick = () => this.openLook();
    $('bShop').onclick = () => this.toggleShop();
    $('pShop').onclick = () => this.toggleShop(true);
    this.shop.onClose = () => {
      if (this.paused) $('pause').classList.remove('hidden');
      this.input.clear();
      ($('game') as HTMLCanvasElement).focus();
    };
    for (const id of ['pSound', 'pMusic']) $(id).onclick = () => $(id === 'pSound' ? 'bSound' : 'bMusic').click();
    $('taskText').onclick = () => {
      if (!this.uiOpen) this.navigateTaskAgain();
      ($('game') as HTMLCanvasElement).focus();
    };
    $('pCity').onclick = () => {
      this.setPaused(false);
      const n = this.destruct.restore([...this.cars, this.player]);
      if (n) this.audio.buy();
      this.hud.toast(n ? `Miasto naprawione! Poprawione rzeczy: ${n} 🔧` : 'Wszystko w mieście jest w porządku 👍', n ? 'good' : 'info');
    };
    $('pSettings').onclick = () => {
      $('pause').classList.add('hidden');
      this.settings.toggle(true);
    };
    $('btnSettings').onclick = async () => {
      if (await unlockProfile(this.save.profile)) this.settings.toggle(true);
    };
    this.settings.onClose = () => {
      if (this.paused) $('pause').classList.remove('hidden');
      // z ekranu startowego gra jeszcze nie działa – zmiany zapisujemy od razu
      if (this.state === 'menu') this.save.flush();
      ($('game') as HTMLCanvasElement).focus();
    };
    // --- mapa interaktywna i GPS
    this.map.onPick = (p) => this.onMapPick(p);
    $('mzIn').onclick = () => this.map.zoomBy(1.4);
    $('mzOut').onclick = () => this.map.zoomBy(1 / 1.4);
    $('mzHome').onclick = () => this.map.resetView();
    this.nav.onChange = () => {
      if (!this.nav.active) this.gpsPanel.hide();
      if (this.mapOpen) this.showMapInfo();
    };
    $('objective').onclick = () => {
      const next = this.missions.nextMission();
      const t = next ? this.missionTarget(next) : null;
      if (t && !this.uiOpen) this.startNav(t);
      ($('game') as HTMLCanvasElement).focus();
    };
  }

  // ------------------------------------------------------------------ GPS / MAPA
  private playerPos(): { x: number; z: number; yaw: number } {
    const c = this.inCar;
    return c ? { x: c.x, z: c.z, yaw: c.yaw } : { x: this.player.x, z: this.player.z, yaw: this.player.yaw };
  }

  private missionTarget(def: MissionDef): NavTarget | null {
    const n = this.npcs.list.find((q) => q.key === 'mission:' + def.id);
    if (!n) return null;
    const label = def.place ?? def.title;
    return { x: n.x, z: n.z, label, icon: def.icon, kind: 'mission', id: n.key, say: label.toLocaleLowerCase('pl') };
  }

  /** cel do osoby zlecającej zadanie w mieście */
  private activityTarget(def: ActivityDef): NavTarget | null {
    const n = this.npcs.list.find((q) => q.key === 'activity:' + def.id);
    return n ? { x: n.x, z: n.z, label: def.place, icon: def.icon, kind: 'activity', id: n.key, say: def.place.toLocaleLowerCase('pl') } : null;
  }

  /** GPS do bieżącego punktu zadania (null = zadanie nie potrzebuje już prowadzenia) */
  private navigateTask(t: Target | null): void {
    if (t) this.startNav({ x: t.x, z: t.z, label: t.label, icon: t.icon, kind: 'activity', id: 'task:' + this.tasks.id, say: t.say ?? t.label.toLocaleLowerCase('pl') });
    else if (this.nav.target?.id?.startsWith('task:')) this.nav.cancel();
  }

  private navigateTaskAgain(): boolean {
    const t = this.tasks.current?.gps() ?? this.tasks.target();
    if (t) this.navigateTask(t);
    return !!t;
  }

  private applyGpsSettings(): void {
    const s = this.save.data.settings;
    this.nav.voiceOn = s.gpsVoice;
    this.routeView.lines = s.gpsLights;
    this.gpsPanel.setVoice(s.gpsVoice);
  }

  private navPos(): NavPos {
    const c = this.inCar;
    return c ? { x: c.x, z: c.z, yaw: c.yaw, speed: c.speed, inCar: true } : { x: this.player.x, z: this.player.z, yaw: this.player.yaw, speed: this.player.speed, inCar: false };
  }

  /** wyłączenie GPS przez gracza (lub wyścig): bez spóźnionych komunikatów o starej trasie */
  cancelNav(): void {
    this.nav.cancel();
    this.speech.stop('gps');
  }

  startNav(t: NavTarget): void {
    this.speech.stop('gps'); // nowa trasa: stare komunikaty są już nieaktualne
    this.nav.setTarget(t, this.navPos());
    this.audio.click();
  }

  /** wybór konkretnego celu na mapie: GPS startuje od razu, a mapa się zamyka */
  private navigateFromMap(t: NavTarget): void {
    const same = this.nav.active && this.nav.target && this.nav.target.id === t.id && t.id !== undefined;
    this.map.selected = t.id ?? null;
    this.map.customPin = null;
    this.mapSel = t;
    this.toggleMap(false);
    if (!same) this.startNav(t);
  }

  private onMapPick(p: MapPick): void {
    if ('marker' in p) {
      const m = p.marker;
      let t: NavTarget | null;
      if (m.kind === 'mission') {
        const def = MISSIONS.find((q) => 'mission:' + q.id === m.id)!;
        t = this.missionTarget(def);
      } else if (m.kind === 'activity') {
        const def = ACTIVITIES.find((q) => 'activity:' + q.id === m.id);
        t = def ? this.activityTarget(def) : { x: m.x, z: m.z, label: m.label ?? 'Zadanie', icon: m.icon, kind: 'activity', id: 'task:' + this.tasks.id, say: this.tasks.target()?.say };
      } else {
        const kind = m.kind === 'garage' || m.kind === 'workshop' || m.kind === 'race' ? m.kind : 'car';
        t = { x: m.x, z: m.z, label: m.label ?? 'Cel', icon: m.icon, kind, id: m.id };
      }
      if (t) this.navigateFromMap(t);
      return;
    }
    const s = snapToRoad(p.point.x, p.point.z);
    this.map.selected = null;
    this.map.customPin = s.p;
    this.mapSel = { x: s.p.x, z: s.p.z, label: 'Własny punkt', icon: '📍', kind: 'custom', say: 'wybrany punkt' };
    this.showMapInfo();
    this.audio.click();
  }

  private showMapInfo(): void {
    const box = $('mapInfo');
    const t = this.mapSel;
    const active = this.nav.active ? this.nav.target : null;
    const activeHtml = active
      ? `<div class="info-card"><h3>${active.icon} ${active.label}</h3><p>Nawigacja włączona.</p>
         <div class="menu-buttons"><button class="btn red" id="miCancel">✖ Anuluj GPS</button></div></div>`
      : '';
    if (t && t.kind === 'custom' && !(active && Math.hypot(active.x - t.x, active.z - t.z) < 1)) {
      const dist = Math.round(Navigation.distance(this.playerPos(), t));
      box.innerHTML = `${activeHtml}<div class="info-card"><h3>${t.icon} ${t.label}</h3><p>Cel przesunięty na najbliższą ulicę (${dist} m).</p>
        <div class="menu-buttons"><button class="btn purple" id="miGps">📍 Jedź tutaj</button></div></div>`;
    } else {
      box.innerHTML = activeHtml || '<div class="info-card"><p>👆 Dotknij szkoły lub miejsca – GPS ruszy od razu.</p></div>';
    }
    const go = document.getElementById('miGps');
    if (go && t) go.onclick = () => this.navigateFromMap(t);
    const cn = document.getElementById('miCancel');
    if (cn) cn.onclick = () => {
      this.cancelNav();
      this.mapSel = null;
      this.map.customPin = null;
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
    this.gpsPanel.hide();
    this.map.selected = null;
    this.map.customPin = null;
    this.mapSel = null;
    const talk = this.inCar ? '' : t.kind === 'mission' ? ' – porozmawiaj z nauczycielem!' : t.id?.startsWith('activity:') ? ' – porozmawiaj, żeby zacząć zadanie!' : '';
    this.events.emit('toast', { text: `Jesteś na miejscu: ${t.label}${talk}`, kind: 'good' });
  }

  private updateGps(dt: number): void {
    if (this.arriveTimer > 0) {
      this.arriveTimer -= dt;
      if (this.arriveTimer <= 0) $('arrive').classList.add('hidden');
    }
    const info = this.nav.update(dt, this.navPos());
    this.gpsInfo = info;
    if (!info || info.arrived || !this.nav.target) return;
    this.gpsPanel.show(info, this.nav.target, !!this.inCar);
  }

  private setPaused(v: boolean): void {
    if (this.dialog.open) return;
    this.paused = v;
    if (v) this.fillAchievements();
    $('pause').classList.toggle('hidden', !v);
    this.input.clear();
  }

  private toggleMap(force?: boolean): void {
    if (this.dialog.open || this.paused || this.shop.open) return;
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
      const lv = getLevel(effectiveLevel(this.save.data, m.subject));
      const active = this.nav.active && this.nav.target?.id === 'mission:' + m.id;
      return `<button type="button" class="m-item ${active ? 'sel' : ''}" data-m="${m.id}"><span class="ic">${m.icon}</span><span class="m-txt">${m.place ?? m.title}<small>${m.title} · ${m.npc.name} · ${lv.icon} ${lv.name} · ukończono ${p.done}×</small></span><span class="st">${stars}</span></button>`;
    }).join('');
    list.innerHTML += `<h3 class="m-head">Zadania w mieście</h3>` + ACTIVITIES.map((a) => {
      const sel = this.nav.active && this.nav.target?.id === 'activity:' + a.id;
      const now = this.tasks.id === a.id;
      return `<button type="button" class="m-item ${sel ? 'sel' : ''}" data-a="${a.id}"><span class="ic">${a.icon}</span><span class="m-txt">${a.title}<small>${a.desc}${a.car ? ' · potrzebne auto' : ''}</small></span><span class="st">${now ? '▶' : ''}</span></button>`;
    }).join('');
    list.querySelectorAll<HTMLElement>('.m-item').forEach((el) => {
      el.onclick = () => {
        const def = MISSIONS.find((q) => q.id === el.dataset.m);
        const act = ACTIVITIES.find((q) => q.id === el.dataset.a);
        const t = def ? this.missionTarget(def) : act ? this.activityTarget(act) : null;
        if (t) this.navigateFromMap(t);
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
    // animacja: podejście do drzwi od strony, z której stoi gracz, i usadowienie się na fotelu
    const dx = this.player.x - car.x,
      dz = this.player.z - car.z;
    const lat = Math.cos(car.yaw) * dx - Math.sin(car.yaw) * dz;
    const side = Math.sign(lat || 1);
    const from = { x: this.player.model.root.position.x, z: this.player.model.root.position.z };
    this.audio.door();
    this.player.playSeat('in', from, car.local(side * (car.def.width / 2 + 0.28), 0.05), car.local(side * 0.35, 0.05), car.yaw, (k) => car.model.setDoor(side, doorOpen(k)), finish);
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
    const side = Math.sign(lat || 1);
    this.player.setActive(true);
    this.player.teleport(spot.x, spot.z, car.yaw);
    this.player.postStep();
    this.player.playSeat('out', { x: spot.x, z: spot.z }, car.local(side * (car.def.width / 2 + 0.28), 0.05), car.local(side * 0.35, 0.05), car.yaw, (k) => car.model.setDoor(side, doorOpen(k)));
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
      if (npc.kind === 'mission') this.dialog.openIntro(npc.def as MissionDef);
      else this.openActivityIntro(npc.def as ActivityDef);
      return;
    }
    if (bestCar) {
      if (bestCar.locked) return this.tryBuy(bestCar);
      this.enterCar(bestCar);
    }
  }

  private tryBuy(car: Car): void {
    const price = car.def.price;
    const need = car.def.level ?? 1;
    if (this.progress.level.level < need) {
      this.events.emit('toast', { text: `${car.def.name}: potrzebny ⭐ poziom ${need} (masz ${this.progress.level.level}). Ucz się i wykonuj zadania – doświadczenie rośnie!`, kind: 'info' });
      return;
    }
    const now = this.t;
    if (this.buyPending && this.buyPending.id === car.def.id && this.buyPending.until > now) {
      this.buyPending = null;
      if (this.buyCar(car)) this.enterCar(car, true);
      return;
    }
    if (this.save.data.money < price) {
      this.events.emit('toast', { text: `${car.def.name}: brakuje ${price - this.save.data.money} monet. Zbieraj monety! 🪙`, kind: 'bad' });
      return;
    }
    this.buyPending = { id: car.def.id, until: now + 4 };
    this.events.emit('toast', { text: `Kupić ${car.def.name} za ${price} 🪙? ${this.touch.active ? 'Dotknij jeszcze raz.' : 'Naciśnij E jeszcze raz.'}`, kind: 'info' });
  }

  /** płaci za auto i odblokowuje je (w sklepie albo przy aucie) */
  private buyCar(car: Car): boolean {
    const price = car.def.price;
    if (!car.locked || this.save.data.money < price || this.progress.level.level < (car.def.level ?? 1)) return false;
    this.save.data.money -= price;
    this.save.data.unlockedCars.push(car.def.id);
    car.setLocked(false);
    this.save.save();
    this.events.emit('money', { total: this.save.data.money, delta: 0 });
    this.audio.buy();
    this.progress.addXp(50);
    this.progress.unlock('first_car');
    this.events.emit('toast', { text: `Kupiono: ${car.def.name}! 🎉`, kind: 'good' });
    return true;
  }

  /** zakup dodatku do stroju */
  private buyItem(item: LookItem): boolean {
    const d = this.save.data;
    if (d.money < item.price) return false;
    d.money -= item.price;
    d.owned.push(itemKey(item));
    this.save.save();
    this.events.emit('money', { total: d.money, delta: 0 });
    this.audio.buy();
    this.progress.unlock('shopper');
    this.events.emit('toast', { text: `Kupiono: ${item.name}! 🎉`, kind: 'good' });
    return true;
  }

  private openLook(): void {
    $('pause').classList.add('hidden');
    this.lookUi.toggle(true, !!this.inCar);
    this.frameCharacter();
  }

  private toggleShop(fromPause = false): void {
    if (this.shop.open) return this.shop.toggle(false);
    if (this.state !== 'play' || this.dialog.open || this.mapOpen || this.settings.open || this.ws.active || this.lookUi.open || this.race.active) return;
    if (this.paused && !fromPause) return;
    $('pause').classList.add('hidden');
    this.input.clear();
    this.shop.toggle(true);
  }

  // ------------------------------------------------------------------ ZADANIA W MIEŚCIE
  private activityHost(): ActivityHost {
    const g = this;
    return {
      scene: this.scene,
      mats: this.mats,
      phys: this.phys,
      city: this.city,
      fx: this.fx,
      audio: this.audio,
      hud: this.hud,
      dialog: this.dialog,
      speech: this.speech,
      player: () => g.player,
      car: () => g.inCar,
      pos: () => g.playerPos(),
      level: (s: Subject) => getLevel(effectiveLevel(g.save.data, s)).index,
      money: (coins) => {
        g.save.data.money += coins;
        g.events.emit('money', { total: g.save.data.money, delta: coins });
      },
      xp: (n) => g.progress.addXp(n),
      track: (kind, n) => g.daily(kind, n),
      unlock: (id) => g.progress.unlock(id),
      learnMiss: (lang, words) => {
        for (const w of words) {
          const id = wordId(lang, w);
          if (id) noteAnswer(g.save.data.learn, id, false, 1);
        }
        g.save.markDirty();
      },
      npcPos: (id) => g.npcs.list.find((n) => n.key === 'activity:' + id) ?? null,
    };
  }

  private openActivityIntro(def: ActivityDef): void {
    const running = this.tasks.current ? ACTIVITIES.find((a) => a.id === this.tasks.id) : undefined;
    const same = running?.id === def.id;
    const text = same ? 'To zadanie już trwa. Powodzenia!' : running ? `Masz już zadanie „${running.title}”. Przerwać je i zacząć to?<br><br>${def.intro}` : def.intro;
    this.dialog.card({
      emoji: def.npc.emoji,
      name: def.npc.name,
      sub: `${def.icon} ${def.title}${def.car ? ' · potrzebne auto' : ''}`,
      text,
      buttons: [
        {
          label: same ? '👍 Gram dalej' : '▶ Zaczynamy!',
          cls: 'green',
          run: () => {
            this.dialog.close();
            if (!same) this.tasks.start(def.id);
          },
        },
        { label: same ? '✖ Przerwij zadanie' : 'Nie teraz', cls: same ? 'red' : 'blue', run: () => {
          this.dialog.close();
          if (same) this.tasks.cancel();
        } },
      ],
    });
  }

  private onTaskDone(id: ActivityId, r: Result): void {
    const def = ACTIVITIES.find((a) => a.id === id)!;
    const { coins, xp, note } = this.activityPrize(id, r);
    if (coins) {
      this.save.data.money += coins;
      this.events.emit('money', { total: this.save.data.money, delta: coins });
    }
    if (xp) this.progress.addXp(xp);
    if (r.stars > 0) {
      this.daily(id);
      this.audio.fanfare();
    }
    this.save.save();
    this.input.clear();
    this.dialog.card({
      emoji: def.icon,
      name: r.stars ? 'Brawo!' : 'Prawie się udało!',
      sub: r.stars ? '⭐'.repeat(r.stars) + '☆'.repeat(3 - r.stars) : def.title,
      text: r.text,
      extra: `<div class="reward">${coins ? `+${coins} 🪙 · ` : ''}+${xp} XP</div>${note ? `<div class="lvl-note">${note}</div>` : ''}`,
      buttons: [{ label: '👍 Super', cls: 'green', run: () => this.dialog.close() }],
    });
  }

  /** to samo zadanie jednego dnia daje coraz mniej, a w zadaniach z pytaniami liczy się też wiedza */
  private activityPrize(id: ActivityId, r: Result): { coins: number; xp: number; note: string } {
    if (r.stars <= 0) return { coins: r.coins, xp: r.xp, note: '' };
    const counts = countsFor(this.save.data, dayKey());
    const done = counts[id] ?? 0;
    counts[id] = done + 1;
    const day = activityDayFactor(done);
    const know = r.know ? knowledgeFactor(r.know.firstTry, r.know.total) : 1;
    const notes: string[] = [];
    if (r.know && r.know.firstTry < r.know.total) notes.push(`🧠 Dobrze od razu: ${r.know.firstTry}/${r.know.total} – za komplet jest więcej monet.`);
    if (day === 0) notes.push('🎈 Dzisiaj monety z tego zadania już masz – teraz grasz dla zabawy. Jutro znowu się liczą!');
    else if (day < 1) notes.push('🔁 To już drugi raz dzisiaj – połowa nagrody.');
    return { coins: Math.round(r.coins * day * know), xp: day ? Math.round(r.xp * day) : 5, note: notes.join('<br>') };
  }

  /** postęp wyzwań dnia (nagrody przyznają się same) */
  private daily(kind: DailyKind, n = 1): void {
    const d = (this.save.data.daily = checkDay(this.save.data.daily));
    for (const r of trackDaily(d, kind, n)) {
      this.save.data.money += r.def.coins + (r.all ? DAILY_BONUS : 0);
      this.events.emit('money', { total: this.save.data.money, delta: r.def.coins });
      this.events.emit('toast', { text: `🎯 Wyzwanie dnia: ${r.def.text} – +${r.def.coins} 🪙`, kind: 'good' });
      if (r.all) {
        this.events.emit('toast', { text: `🏅 Wszystkie wyzwania dnia! +${DAILY_BONUS} 🪙`, kind: 'good' });
        this.progress.unlock('daily');
      }
    }
    this.save.markDirty();
    if (this.shop?.open) this.shop.render();
  }

  /** kamera przed postacią (okno „Wygląd”): postać po lewej albo nad oknem */
  private frameCharacter(): void {
    if (this.inCar) return;
    this.player.halt();
    const p = this.player.model.root.position;
    const want = window.innerHeight > window.innerWidth ? 5 : 3.4;
    // postać obraca się w stronę, w której kamera ma najwięcej miejsca
    let yaw = this.player.yaw,
      dist = 0;
    for (const a of [0, 0.7, -0.7, 1.4, -1.4, 2.3, -2.3, Math.PI]) {
      const y = this.player.yaw + a;
      const free = this.freeAhead(p.x, p.z, y, want);
      if (free > dist + 0.3) {
        dist = free;
        yaw = y;
      }
      if (dist >= want - 0.05) break;
    }
    this.lookDist = Math.max(1.4, Math.min(want, dist));
    this.lookYaw = yaw;
    this.player.face(yaw);
    this.aimLook();
  }

  /** ustawia kamerę okna „Wygląd” tak, żeby postać była w środku części ekranu, której okno nie zasłania */
  private aimLook(): void {
    const card = document.querySelector('#look .look-card');
    if (!card) return;
    const box = card.getBoundingClientRect();
    const W = window.innerWidth,
      H = window.innerHeight;
    // pion: miejsce nad oknem (pod licznikiem monet), poziom: miejsce po lewej stronie okna
    const portrait = H > W;
    const cx = portrait ? W / 2 : box.left / 2;
    const cy = portrait ? (50 + box.top) / 2 : H / 2;
    const dist = this.lookDist;
    const k = (2 * dist * Math.tan(this.rig.camera.fov / 2)) / H; // metry na piksel w odległości postaci
    const side = (W / 2 - cx) * k;
    const down = (H / 2 - cy) * k;
    const p = this.player.model.root.position;
    const fx = Math.sin(this.lookYaw),
      fz = Math.cos(this.lookYaw);
    this.freeCam = {
      p: new Vector3(p.x + fx * dist, p.y + 1.45, p.z + fz * dist),
      t: new Vector3(p.x - fz * side, p.y + 0.9 - down, p.z + fx * side),
    };
  }

  /** ile metrów przed punktem jest pusto (ściany, auta, słupy) – dla kamery w oknie „Wygląd” */
  private freeAhead(x: number, z: number, yaw: number, max: number): number {
    const fx = Math.sin(yaw),
      fz = Math.cos(yaw);
    const wall = this.phys.rayBuilding({ x, y: 1.4, z }, { x: fx, y: 0, z: fz }, max + 0.4) - 0.4;
    let d = 0.8;
    while (d < max && d + 0.4 <= wall && this.phys.isFree(x + fx * (d + 0.4), z + fz * (d + 0.4), 0.45, this.player.body)) d += 0.4;
    return Math.min(d, wall, max);
  }

  private toggleNavKey(): void {
    if (this.nav.active) {
      this.cancelNav();
      this.hud.toast('GPS wyłączony', 'info');
      return;
    }
    if (this.navigateTaskAgain()) return;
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
    this.applyDaylight(this.state === 'play' && this.save.data.settings.dayCycle === 'auto' ? this.dayTime : FIXED_DAY);
    this.scene.render();
    if (this.autoQ && this.state === 'play' && !this.paused && !document.hidden && this.autoQ.sample(this.engine.getDeltaTime())) {
      this.applyQuality(this.autoQ.level, this.autoQ.scale);
      this.save.data.settings.autoGraphics = this.autoQ.level;
    }
    this.input.endFrame();
    this.tickFps(dt);
    const hideTouch = this.state !== 'play' || this.dialog.open || this.mapOpen || this.paused || this.settings.open || this.ws.active || !$('levelUp').classList.contains('hidden') || !$('raceRes').classList.contains('hidden');
    this.touch.setMode(hideTouch ? null : this.inCar ? 'car' : 'foot');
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
    this.sky.follow(cx, cz, this.t);
  }

  private updateSceneBits(dt: number): void {
    // sygnalizacja (ta sama, której słuchają auta z ruchu)
    const colors = { green: new Color3(0.15, 1, 0.3), yellow: new Color3(1, 0.8, 0.1), red: new Color3(1, 0.15, 0.1) };
    this.mats.tlNS.emissiveColor = colors[signal(this.t, 0)];
    this.mats.tlEW.emissiveColor = colors[signal(this.t, 1)];
    this.fx.update(dt);
    // dalekie drzewa w uproszczeniu
    this.lodTimer -= dt;
    if (this.lodTimer <= 0) {
      this.lodTimer = 0.3;
      const cam = this.rig.camera.position;
      this.city.props.updateLod(cam.x, cam.z, profileFor(this.quality, 1).lodDistance);
    }
  }

  private update(dt: number): void {
    const inp = this.input;
    // --- klawisze
    if (inp.wasPressed('escape')) {
      if (this.settings.open) this.settings.toggle(false);
      else if (this.lookUi.open) this.lookUi.toggle(false);
      else if (this.shop.open) this.shop.toggle(false);
      else if (this.mapOpen) this.toggleMap(false);
      else if (this.ws.ui.open && !this.dialog.open && this.t - this.ws.lastDialogClose > 0.15) {
        if (!this.ws.ui.busy) this.ws.close();
      }
      else if (!this.dialog.open && !this.ws.active && this.t - this.ws.lastDialogClose > 0.15) this.setPaused(!this.paused);
    }
    if (!this.paused && !this.dialog.open && !this.settings.open && !this.ws.active) {
      if (inp.wasPressed('m')) this.toggleMap();
      if (inp.wasPressed('k')) this.toggleShop();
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
        if (!this.inCar) this.player.preStep(inp, STEP, false, this.rig.heading);
        for (const c of this.cars) c.preStep(c === this.inCar ? drive : null, STEP);
        this.destruct.check(this.cars, STEP);
        this.traffic.step(STEP, this.t, this.focusPos(), this.playerVehicles(), this.inCar ? null : { x: this.player.x, z: this.player.z, y: this.player.feetY }, this.destruct.fallen());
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
    if (this.player.landed > 0) {
      this.audio.bump(this.player.landed / 3);
      this.player.landed = 0;
    }
    if (!ui) this.destruct.update(dt);
    this.ws.update(dt, this.t);
    this.race.update(dt, this.t);
    // zadanie w mieście czeka, gdy otwarte jest okno albo trwa wyścig czy naprawa
    if (!ui && !this.race.active) this.tasks.update(dt, this.t);
    this.tasks.setVisible(!ui && !this.race.active);
    if (!this.race.active !== this.trafficOn) {
      this.trafficOn = !this.race.active;
      this.applyTraffic();
      if (this.trafficOn) this.tasks.refreshGps();
    }

    // --- cel kamery
    const car = this.inCar;
    const tx = car ? car.model.root.position.x : this.player.model.root.position.x;
    const tz = car ? car.model.root.position.z : this.player.model.root.position.z;
    const tyaw = car ? car.model.root.rotation.y : this.player.model.root.rotation.y;
    const spd = car ? car.speed : this.player.realSpeed();
    this.traffic.render(alpha, this.mats.night > 0.05, tx, tz);
    if (this.freeCam) {
      this.rig.camera.position.copyFrom(this.freeCam.p);
      this.rig.camera.setTarget(this.freeCam.t);
    } else if (!ui || this.state === 'play') this.rig.update(dt, inp, { x: tx, z: tz, yaw: tyaw, speed: spd, maxSpeed: car ? car.def.maxSpeed : 8, y: car ? 0.12 : this.player.visY, big: car?.def.tall }, !!car);
    this.sky.follow(tx, tz, this.t);
    this.refreshCasters(tx, tz);
    this.updatePhase();
    this.updatePlayerBlob();
    if (!this.paused && !this.settings.open && this.save.data.settings.dayCycle === 'auto') this.dayTime = (this.dayTime + dt) % CYCLE;
    this.updateGps(dt);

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
      this.audio.setEngine(true, Math.abs(car.speed) / car.stats().maxSpeed, Math.abs(inp.axis(['s', 'arrowdown'], ['w', 'arrowup'])), car.def.engine);
      this.audio.setSkid(car.drifting ? Math.min(1, Math.abs(car.latSpeed) / 6) : 0);
      // ślady: poślizg, ręczny albo mocne hamowanie przy dużej prędkości
      if (car.drifting || (inp.isDown('space') && Math.abs(car.speed) > 7) || (car.braking && car.speed > 15)) {
        this.skidT -= dt;
        if (this.skidT <= 0) {
          this.skidT = 0.045;
          for (const sx of [-1, 1]) {
            const p = car.local(sx * car.def.width * 0.42, -car.def.length * 0.3);
            // obłoczek kurzu tylko przy prawdziwym poślizgu
            this.fx.skid(p.x, p.z, car.yaw + Math.atan2(car.latSpeed, Math.max(1, Math.abs(car.speed))) * 0.5, sx > 0 && (car.drifting || inp.isDown('space')));
          }
        }
      }
      if (car.lastImpact > 0) {
        this.audio.bump(car.lastImpact);
        this.rig.bump(Math.min(1, car.lastImpact / 18));
        car.lastImpact = 0;
      }
      if (car.curbHit > 0) {
        this.audio.bump(2);
        this.rig.bump(Math.min(0.25, car.curbHit / 90));
        car.curbHit = 0;
      }
      this.save.data.stats.meters += Math.abs(car.speed) * dt;
      this.progress.drive(Math.abs(car.speed) * dt);
      this.meterAcc += Math.abs(car.speed) * dt;
      if (this.meterAcc >= 25) {
        this.daily('meters', Math.floor(this.meterAcc));
        this.meterAcc %= 1;
      }
    } else {
      this.audio.setEngine(false, 0, 0);
      this.audio.setSkid(0);
    }

    // --- monety
    this.coins.update(dt, tx, tz);
    for (const c of this.coins.collect(tx, tz, car ? 3.4 : 2.3)) {
      // z ulicy najwyżej STREET_CAP monet dziennie – dalej można zbierać dla zabawy
      const counts = countsFor(this.save.data, dayKey());
      const gain = streetGain(c.v, counts.street ?? 0);
      this.save.data.coinsTaken.push(c.id);
      this.save.data.stats.coins++;
      if (gain) {
        counts.street = (counts.street ?? 0) + gain;
        this.save.data.money += gain;
        this.progress.addXp(1);
        this.events.emit('money', { total: this.save.data.money, delta: gain });
        if (counts.street >= STREET_CAP) this.events.emit('toast', { text: `🪙 Na dziś masz już komplet z ulic (${STREET_CAP} monet). Zbieraj dla zabawy – jutro znowu się liczą!`, kind: 'info' });
      }
      this.audio.coin(c.v >= 5);
      this.fx.pop(c.x, 1.2, c.z, c.v >= 5);
      this.daily('coins', c.v);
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
    const next = this.missions.nextMission();
    const done = new Set(MISSIONS.filter((m) => this.missions.isDone(m.id)).map((m) => m.id));
    this.npcs.update(this.t, next ? 'mission:' + next.id : null, done, this.nav.target?.id ?? null, [...this.playerVehicles(), ...this.traffic.vehicles()], ui ? 0 : dt, this.rig.camera.position);

    // --- zapis
    this.saveTimer += dt;
    if (this.saveTimer > 3) {
      this.saveTimer = 0;
      this.persist(false);
    }
    this.save.tick(dt);
  }

  private updatePhase(): void {
    const ph = this.save.data.settings.dayCycle === 'auto' ? phaseOf(this.dayTime) : phaseOf(FIXED_DAY);
    if (ph.id === this.phaseId) return;
    const first = !this.phaseId;
    this.phaseId = ph.id;
    this.hud.setPhase(ph.icon, ph.label);
    if (!first && ph.id === 'wieczor') this.hud.toast('🌆 Zapada wieczór – zapalają się latarnie.', 'info');
    if (!first && ph.id === 'poranek') this.hud.toast('🌅 Wstaje nowy dzień!', 'info');
  }

  private updatePlayerBlob(): void {
    const b = this.playerBlob;
    if (!b) return;
    const on = !this.inCar && this.player.model.root.isEnabled();
    if (b.isEnabled() !== on) b.setEnabled(on);
    if (!on) return;
    const p = this.player.model.root.position;
    const ground = this.phys.groundAt(p.x, p.z, this.player.visY + 0.05);
    b.position.set(p.x, ground + 0.016, p.z);
    b.scaling.setAll(Math.max(0.45, 1 - Math.max(0, this.player.visY - ground) * 0.3));
  }

  private onCarHit(car: Car, h: ImpactResult): void {
    const power = Math.min(1, h.dv / 14);
    if (car === this.inCar) this.tasks.onCarHit(power);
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
    return !$('raceRes').classList.contains('hidden') || this.dialog.open || this.ws.ui.open || !!this.ws.active || this.paused || this.settings.open || this.mapOpen || this.race.active || this.shop.open || this.lookUi.open;
  }

  /** awans czeka w kolejce, dopóki nie zamkniesz okna wyniku wyścigu / quizu / warsztatu */
  private flushLevelUp(): void {
    if (!this.pendingLevels.length || this.blockingOverlay() || !$('levelUp').classList.contains('hidden')) return;
    this.showLevelUp(this.pendingLevels.shift()!);
  }

  private showLevelUp(level: number): void {
    $('luNum').textContent = String(level);
    $('luText').textContent = greet('Świetnie Ci idzie, {imie}!', this.save.profile);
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

  /** false = nie ma czego zapisać albo zapis się nie udał */
  private persist(force: boolean): boolean {
    if (this.state !== 'play') return false;
    const d = this.save.data;
    const car = this.inCar;
    d.player = { x: car ? car.x : this.player.x, z: car ? car.z : this.player.z, yaw: car ? car.yaw : this.player.yaw };
    d.inCar = car ? car.def.id : null;
    for (const c of this.cars) d.carPos[c.def.id] = { x: c.x, z: c.z, yaw: c.yaw };
    d.activeNav = this.nav.target ? { ...this.nav.target } : null;
    d.fallen = this.destruct.snapshot();
    d.task = this.tasks.serialize();
    d.timeOfDay = Math.round(this.dayTime);
    this.save.markDirty();
    return force ? this.save.save() : true;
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
        prompt = Math.abs(car.speed) < 6 && !this.touch.active ? '<kbd>E</kbd> wysiądź' : null;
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
        else if (npc && nd < bd) prompt = `<kbd>E</kbd> ${npc.kind === 'mission' ? 'porozmawiaj' : 'zadanie'}: ${npc.def.npc.name} ${npc.def.icon}`;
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
        hud.setObjective(this.touch.active ? '🚗 Podejdź do <b>żółtego auta</b> i dotknij <b>wsiądź</b>' : '🚗 Podejdź do <b>żółtego auta</b> w garażu i naciśnij <kbd>E</kbd>');
      } else if (next) {
        const n = this.npcs.list.find((q) => q.key === 'mission:' + next.id);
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
      if (n.kind === 'mission') {
        const def = n.def as MissionDef;
        out.push({ id: n.key, kind: 'mission', x: n.x, z: n.z, icon: def.icon, color: def.color, important: true, pulse: next?.id === def.id, label: def.place ?? def.title });
      } else {
        const def = n.def as ActivityDef;
        out.push({ id: n.key, kind: 'activity', x: n.x, z: n.z, icon: def.icon, color: def.color, label: def.place });
      }
    }
    const tt = this.tasks.target();
    if (tt) out.push({ id: 'task:' + this.tasks.id, kind: 'activity', x: tt.x, z: tt.z, icon: tt.icon, color: '#ff4d8d', important: true, pulse: true, label: tt.label });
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
    activity: (id: ActivityId) => this.tasks.start(id),
    task: () => this.tasks,
    /** pytanie z generatora (testy wszystkich typów zadań) */
    question: (gen: string, level: number, index: number, seed = 1) => GENERATORS[gen](makeRng(seed), level, index),
    info: () => ({ state: this.state, inCar: this.inCar?.def.id, x: this.inCar?.x ?? this.player.x, z: this.inCar?.z ?? this.player.z, speed: this.inCar?.speed ?? this.player.realSpeed(), money: this.save.data.money, coins: this.coins.remaining }),
    game: this,
  };
}

void getCar;
