// The picture behind the main menu: the next race's road in its own light and weather, with the player's car parked on it
// (parked.ts).
import * as THREE from 'three';
import { CONFIG } from '../config';
import { Ambience } from '../fx/ambience';
import type { LoadedStage } from '../game/session';
import type { RenderContext } from '../render/renderer';
import { WeatherFx } from '../render/weatherFx';
import { skyOf } from '../stage/scenery';
import type { CarSetup } from '../types';
import { ParkedCar, type FreeArea } from './parked';

export type { FreeArea } from './parked';

const _still = new THREE.Vector3();

export class HomeView {
  readonly stage: LoadedStage;
  readonly weather: WeatherFx;
  readonly parked: ParkedCar;
  private readonly rc: RenderContext;
  private readonly air: Ambience | null;
  private readonly cars: readonly [ParkedCar['lit']];
  private given = false;

  constructor(rc: RenderContext, stage: LoadedStage, calm: boolean) {
    this.rc = rc;
    this.stage = stage;
    const p = stage.params;
    const biome = p.def.biome;
    const sky = p.weather ?? 'clear';
    const density = CONFIG.quality[rc.quality].treeDensity;
    rc.setBiome(biome, p.night ?? 0, sky, skyOf(p.def.id));
    this.weather = new WeatherFx(rc, biome, sky, p.night ?? 0, density, stage.visual.roadMats.values(), stage.visual.features.glows, stage.visual.features.roadLights, stage.physics.features.waters, 1, calm, stage.physics.scenery.scene.cloud);
    this.air = CONFIG.weather[sky].fall ? null : new Ambience(rc.scene, biome, density);
    stage.visual.setSky((rc.scene.fog as THREE.Fog).color, rc.daylight());
    this.parked = new ParkedCar(rc, stage, calm, this.weather.wet > 0.5);
    this.parked.enter();
    this.cars = [this.parked.lit];
  }

  setCar(setup: CarSetup): void {
    this.parked.setCar(setup);
  }

  setArea(a: FreeArea | null): void {
    this.parked.setArea(a);
  }

  snap(): void {
    this.parked.snap();
  }

  update(dt: number): void {
    this.parked.update(dt);
    this.weather.update(dt, _still, this.stage.physics.data.zones, this.parked.s, this.cars);
    this.air?.update(dt, this.rc.camera.position);
    this.parked.light(this.weather.dark);
  }

  /** The car stays for the film before the race; the rest of the picture goes. */
  release(): ParkedCar {
    this.given = true;
    this.parked.leave();
    this.dispose();
    return this.parked;
  }

  dispose(): void {
    if (!this.given) this.parked.dispose();
    this.air?.dispose();
    this.weather.dispose();
  }
}
