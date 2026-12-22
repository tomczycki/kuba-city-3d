/**
 * Babylon.js importujemy moduł po module (mniejsza paczka i szybsze ładowanie na telefonie).
 * Część funkcji działa jednak przez „efekty uboczne” osobnych modułów – dołączamy je tutaj.
 * Nowa funkcja silnika, która „nie istnieje” w działaniu, zwykle wymaga dopisania modułu w tym pliku.
 */
import '@babylonjs/core/Engines/Extensions/engine.dynamicTexture'; // szyldy, tablice, proceduralne tekstury
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent'; // cienie
import '@babylonjs/core/Meshes/instancedMesh'; // createInstance
import '@babylonjs/core/Meshes/thinInstanceMesh'; // drzewa, latarnie, auta w ruchu
import '@babylonjs/core/Particles/particleSystemComponent'; // kurz i dym
