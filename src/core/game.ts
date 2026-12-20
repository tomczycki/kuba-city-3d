import { DefaultRenderingPipeline, Engine, Scene, Color3, Vector3 } from '@babylonjs/core';
import { CARS, getCar } from '../config/cars';
import { MISSIONS } from '../config/missions';
import { streetAt } from '../config/world';
import { Car } from '../entities/car';
import { CameraRig } from '../entities/cameraRig';
import { Player } from '../entities/player';
import { Mats } from '../gfx/materials';
import { MissionManager } from '../missions/missionManager';
import { Physics } from '../physics/physics';
import { DialogUI } from '../ui/dialog';
import { Hud } from '../ui/hud';
import { MapRenderer, type MapMarker, type MapState } from '../ui/minimap';
import { City } from '../world/city';
import { Coins } from '../world/coins';
import { Effects } from '../world/effects';
import { MissionNpcs } from '../world/npcs';
import { Sky } from '../world/sky';
import { AudioManager } from './audio';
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
  map!: MapRenderer;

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
  private freeCam: { p: Vector3; t: Vector3 } | null = null;

  get uiOpen(): boolean {
    return this.dialog.open || this.mapOpen || this.paused;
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
    for (const c of this.cars) this.sky.shadows.addShadowCaster(c.model.tilt.getChildMeshes()[0]);
    this.sky.shadows.addShadowCaster(this.player.model.body.getChildMeshes()[0]);

    await setLoad(85, 'Interfejs…');
    this.setupPipeline();
    this.dialog = new DialogUI(this.audio, this.missions);
    this.map = new MapRenderer(this.city.map);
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
    this.events.on('missionDone', ({ id }) => {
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

  private setupPipeline(): void {
    const p = new DefaultRenderingPipeline('pipe', true, this.scene, [this.rig.camera]);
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

  private setupCars(): void {
    const g = this.city.anchor('garage');
    if (g) this.garagePos = { x: g.door.x, z: g.door.z, rot: g.rot };
    CARS.forEach((def, i) => {
      const slot = g?.slots[i] ?? { x: -20 + i * 6, z: -110, rot: 0 };
      const sv = this.save.data.carPos[def.id];
      const car = new Car(def, this.scene, this.mats, this.phys, sv?.x ?? slot.x, sv?.z ?? slot.z, sv?.yaw ?? slot.rot);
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
  }

  private syncButtons(): void {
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
    this.dialog.onClose = () => ($('game') as HTMLCanvasElement).focus();
  }

  private setPaused(v: boolean): void {
    if (this.dialog.open) return;
    this.paused = v;
    $('pause').classList.toggle('hidden', !v);
    this.input.clear();
  }

  private toggleMap(force?: boolean): void {
    if (this.dialog.open || this.paused) return;
    this.mapOpen = force ?? !this.mapOpen;
    $('mapOverlay').classList.toggle('hidden', !this.mapOpen);
    this.input.clear();
    if (this.mapOpen) this.fillMissionList();
  }

  private fillMissionList(): void {
    const list = $('missionList');
    list.innerHTML = MISSIONS.map((m) => {
      const p = this.missions.progress(m.id);
      const stars = p.bestStars ? '⭐'.repeat(p.bestStars) : '—';
      return `<div class="m-item"><span class="ic">${m.icon}</span><div>${m.title}<small>${m.npc.name} · ukończono ${p.done}×</small></div><span class="st">${stars}</span></div>`;
    }).join('');
    const d = this.save.data;
    $('statsBox').innerHTML = `<h3>Statystyki</h3><div>🪙 Zebrane monety: ${d.stats.coins}</div><div>🚗 Przejechano: ${(d.stats.meters / 1000).toFixed(1)} km</div><div>✅ Dobre odpowiedzi: ${d.stats.correct}/${d.stats.answers}</div>`;
  }

  // ------------------------------------------------------------------ AKCJE
  private enterCar(car: Car, silent = false): void {
    if (this.inCar) return;
    this.inCar = car;
    car.setOccupied(true);
    this.player.setActive(false);
    this.save.data.flags.enteredCar = true;
    this.save.data.currentCar = car.def.id;
    if (!silent) this.audio.door();
    this.events.emit('enterCar', { id: car.def.id });
  }

  private exitCar(): void {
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
    this.player.setActive(true);
    this.player.teleport(spot.x, spot.z, car.yaw);
    this.player.postStep();
    car.setOccupied(false);
    this.inCar = null;
    this.audio.door();
    this.audio.setEngine(false, 0, 0);
    this.audio.setSkid(0);
    this.events.emit('exitCar', { id: car.def.id });
  }

  private interact(): void {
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

  private returnToGarage(): void {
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
    if (this.state === 'menu') this.menuCamera(dt);
    else if (this.state === 'play') this.update(dt);
    this.updateSceneBits(dt);
    this.scene.render();
    this.input.endFrame();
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
      if (this.mapOpen) this.toggleMap(false);
      else if (!this.dialog.open) this.setPaused(!this.paused);
    }
    if (!this.paused && !this.dialog.open) {
      if (inp.wasPressed('m')) this.toggleMap();
    }
    const ui = this.uiOpen;
    if (!ui) {
      if (inp.wasPressed('e')) this.interact();
      if (inp.wasPressed('r')) this.returnToGarage();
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

    // --- cel kamery
    const car = this.inCar;
    const tx = car ? car.model.root.position.x : this.player.model.root.position.x;
    const tz = car ? car.model.root.position.z : this.player.model.root.position.z;
    const tyaw = car ? car.model.root.rotation.y : this.player.model.root.rotation.y;
    const spd = car ? car.speed : this.player.realSpeed();
    if (this.freeCam) {
      this.rig.camera.position.copyFrom(this.freeCam.p);
      this.rig.camera.setTarget(this.freeCam.t);
    } else if (!ui || this.state === 'play') this.rig.update(dt, inp, { x: tx, z: tz, yaw: tyaw, speed: spd, maxSpeed: car ? car.def.maxSpeed : 8 }, !!car);
    this.sky.follow(tx, tz, dt, this.t);

    // --- audio / efekty jazdy
    if (car && !ui) {
      this.audio.setEngine(true, Math.abs(car.speed) / car.def.maxSpeed, Math.abs(inp.axis(['s', 'arrowdown'], ['w', 'arrowup'])));
      this.audio.setSkid(car.drifting ? Math.min(1, Math.abs(car.latSpeed) / 6) : 0);
      if (car.lastImpact > 0) {
        this.audio.bump(car.lastImpact);
        this.rig.bump(Math.min(1, car.lastImpact / 18));
        car.lastImpact = 0;
      }
      this.save.data.stats.meters += Math.abs(car.speed) * dt;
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
      this.events.emit('money', { total: this.save.data.money, delta: c.v });
      this.audio.coin(c.v >= 5);
      this.fx.pop(c.x, 1.2, c.z, c.v >= 5);
      this.save.markDirty();
      this.hud.setCoinsLeft(this.coins.remaining);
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
    const max = car ? car.def.maxSpeed : 8;
    hud.setSpeed(Math.abs(spd) * 3.6, Math.abs(spd) / max, !!car);
    hud.setStreet(streetAt(x, z));

    // podpowiedzi
    let prompt: string | null = null;
    if (!this.uiOpen) {
      if (car) {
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
        if (npc && nd < bd) prompt = `<kbd>E</kbd> porozmawiaj: ${npc.def.npc.name} ${npc.def.icon}`;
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
    const st: MapState = { x, z, yaw: car ? car.yaw : this.player.yaw, markers, coins: this.coins.list };
    const camYaw = this.rig.heading;
    st.yaw = this.mapOpen ? 0 : camYaw;
    if (this.mapOpen) {
      st.yaw = car ? car.yaw : this.player.yaw;
      this.map.drawBig(st, this.t);
    } else this.map.drawMini(st, this.t);
  }

  private collectMarkers(): MapMarker[] {
    const out: MapMarker[] = [];
    const next = this.missions.nextMission();
    for (const n of this.npcs.list) {
      out.push({ x: n.x, z: n.z, icon: '❗', color: n.def.color, important: true, pulse: next?.id === n.def.id, label: n.def.npc.name });
    }
    const g = this.city.anchor('garage');
    if (g) out.push({ x: g.x, z: g.z, icon: '🏠', color: '#ffb703', important: true, label: 'Garaż' });
    for (const c of this.cars) out.push({ x: c.x, z: c.z, icon: c === this.inCar ? '' : '🚗', color: c.def.body, label: c === this.inCar ? undefined : c.def.name });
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
    freeCam: (p: number[] | null, t?: number[]) => {
      this.freeCam = p && t ? { p: new Vector3(p[0], p[1], p[2]), t: new Vector3(t[0], t[1], t[2]) } : null;
    },
    enter: (i: number) => this.enterCar(this.cars[i], true),
    info: () => ({ state: this.state, inCar: this.inCar?.def.id, x: this.inCar?.x ?? this.player.x, z: this.inCar?.z ?? this.player.z, speed: this.inCar?.speed ?? this.player.realSpeed(), money: this.save.data.money, coins: this.coins.remaining }),
    game: this,
  };
}

void getCar;
