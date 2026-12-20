import { Color3, Scene, StandardMaterial } from '@babylonjs/core';

/** Współdzielone materiały: kolory idą z wierzchołków, więc wystarczą dwa (+ sygnalizacja świetlna). */
export class Mats {
  flat: StandardMaterial;
  glow: StandardMaterial;
  /** światła sygnalizacji: NS i EW (zmieniają kolor) */
  tlNS: StandardMaterial;
  tlEW: StandardMaterial;

  constructor(private scene: Scene) {
    this.flat = new StandardMaterial('flat', scene);
    this.flat.diffuseColor = new Color3(1, 1, 1);
    this.flat.specularColor = new Color3(0, 0, 0);

    this.glow = new StandardMaterial('glow', scene);
    this.glow.disableLighting = true;
    this.glow.emissiveColor = new Color3(1, 1, 1);
    this.glow.diffuseColor = new Color3(0, 0, 0);
    this.glow.specularColor = new Color3(0, 0, 0);

    this.tlNS = this.makeTl('tlNS');
    this.tlEW = this.makeTl('tlEW');
  }

  private makeTl(name: string): StandardMaterial {
    const m = new StandardMaterial(name, this.scene);
    m.disableLighting = true;
    m.diffuseColor = new Color3(0, 0, 0);
    m.specularColor = new Color3(0, 0, 0);
    m.emissiveColor = new Color3(0.2, 1, 0.3);
    return m;
  }
}
