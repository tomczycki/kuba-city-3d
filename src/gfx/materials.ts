import { Color3 } from '@babylonjs/core/Maths/math.color';
import { FresnelParameters } from '@babylonjs/core/Materials/fresnelParameters';
import { Scene } from '@babylonjs/core/scene';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import type { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { asphaltTexture, blobTexture, envTexture, grassTexture, lightTexture, pavingTexture } from './textures';

/** kolor „szkła” okien zapalanych wieczorem (kolory wierzchołków są przez niego dzielone) */
export const WINDOW_LIT_DIFFUSE: [number, number, number] = [0.34, 0.45, 0.66];

/** Ile metrów świata przypada na jedno powtórzenie tekstury nawierzchni. */
export const TEX_SCALE = { asphalt: 9, paving: 4, grass: 11 };

const black = () => new Color3(0, 0, 0);

/** Współdzielone materiały: kolory idą z wierzchołków, więc wystarczy ich niewiele. */
export class Mats {
  flat: StandardMaterial;
  glow: StandardMaterial;
  /** nawierzchnie z fakturą */
  asphalt: StandardMaterial;
  paving: StandardMaterial;
  grass: StandardMaterial;
  /** okna, które wieczorem się zapalają */
  windowLit: StandardMaterial;
  /** szyby samochodów */
  carGlass: StandardMaterial;
  /** lakiery samochodów: błyszczący, metaliczny, matowy */
  carGloss: StandardMaterial;
  carMetal: StandardMaterial;
  carMatte: StandardMaterial;
  /** światła sygnalizacji: NS i EW (zmieniają kolor) */
  tlNS: StandardMaterial;
  tlEW: StandardMaterial;
  /** klosze latarni (świecą po zmroku) i plamy światła na ziemi */
  lampBulb: StandardMaterial;
  lampPool: StandardMaterial;
  headBeam: StandardMaterial;
  /** miękkie cienie kontaktowe pod autami i postaciami */
  blobCar: StandardMaterial;
  blobRound: StandardMaterial;
  env: Texture;
  /** 0 = dzień, 1 = noc (ustawiane przez cykl dnia) */
  night = 0;

  constructor(private scene: Scene) {
    this.flat = this.solid('flat');
    this.env = envTexture(scene);

    const ground = (name: string, tex: Texture) => {
      const m = this.solid(name);
      tex.anisotropicFilteringLevel = 4;
      m.diffuseTexture = tex;
      // tekstury są lekko ciemniejsze od bieli – wyrównujemy jasność
      m.diffuseColor = new Color3(1.07, 1.07, 1.07);
      return m;
    };
    this.asphalt = ground('asphalt', asphaltTexture(scene));
    this.paving = ground('paving', pavingTexture(scene));
    this.grass = ground('grass', grassTexture(scene));

    this.windowLit = this.solid('windowLit');
    this.windowLit.diffuseColor = new Color3(...WINDOW_LIT_DIFFUSE);

    // siłę odbicia ustalają kolory Fresnela: mocniej przy krawędziach, słabiej na wprost
    const reflect = (m: StandardMaterial, edge: number, center: number) => {
      m.reflectionTexture = this.env;
      m.reflectionFresnelParameters = new FresnelParameters({
        bias: 0.12,
        power: 2,
        leftColor: new Color3(edge, edge, edge),
        rightColor: new Color3(center, center, center),
      });
    };
    const car = (name: string, spec: number, power: number, emis: number) => {
      const m = new StandardMaterial(name, scene);
      m.diffuseColor = new Color3(1, 1, 1);
      m.specularColor = new Color3(spec, spec, spec);
      m.specularPower = power;
      m.emissiveColor = new Color3(emis, emis, emis);
      return m;
    };
    this.carGloss = car('carGloss', 0.45, 96, 0);
    reflect(this.carGloss, 0.45, 0.06);
    this.carMetal = car('carMetal', 0.85, 24, 0.05);
    reflect(this.carMetal, 0.6, 0.18);
    this.carMatte = car('carMatte', 0, 1, 0.03);
    this.carGlass = car('carGlass', 0.9, 128, 0.02);
    this.carGlass.diffuseColor = new Color3(0.16, 0.23, 0.33);
    reflect(this.carGlass, 0.75, 0.22);

    this.glow = this.emitter('glow', new Color3(1, 1, 1));
    this.tlNS = this.emitter('tlNS', new Color3(0.2, 1, 0.3));
    this.tlEW = this.emitter('tlEW', new Color3(0.2, 1, 0.3));
    this.lampBulb = this.emitter('lampBulb', new Color3(0.75, 0.74, 0.68));

    // plamy światła: dodawanie jasności (bez oświetlania innych obiektów – tanie także na telefonie)
    const pool = (name: string, tex: Texture, color: Color3) => {
      const m = this.emitter(name, color);
      m.opacityTexture = tex;
      m.alphaMode = 1; // ADD
      m.disableDepthWrite = true;
      m.zOffset = -3;
      m.alpha = 0;
      return m;
    };
    this.lampPool = pool('lampPool', lightTexture(scene, 'round'), new Color3(1, 0.86, 0.55));
    this.headBeam = pool('headBeam', lightTexture(scene, 'beam'), new Color3(1, 0.97, 0.82));

    const blob = (name: string, tex: Texture, alpha: number) => {
      const m = this.emitter(name, black());
      m.opacityTexture = tex;
      m.disableDepthWrite = true;
      m.zOffset = -2;
      m.alpha = alpha;
      return m;
    };
    this.blobCar = blob('blobCar', blobTexture(scene, true), 0.55);
    this.blobRound = blob('blobRound', blobTexture(scene), 0.42);
  }

  private solid(name: string): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.diffuseColor = new Color3(1, 1, 1);
    m.specularColor = black();
    return m;
  }

  private emitter(name: string, color: Color3): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.disableLighting = true;
    m.diffuseColor = black();
    m.specularColor = black();
    m.emissiveColor = color;
    return m;
  }
}
