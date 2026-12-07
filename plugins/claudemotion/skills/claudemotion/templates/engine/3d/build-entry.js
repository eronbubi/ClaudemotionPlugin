// Build: npm i three@0.187.0 opentype.js@1.3.4 esbuild; copy three/examples/jsm/loaders/TTFLoader.js to ./TTFLoader.local.js
// with its opentype CDN import replaced by 'opentype.js'; then
// npx esbuild build-entry.js --bundle --format=iife --minify --legal-comments=eof --outfile=three.bundle.js
import * as THREE_CORE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TextGeometry } from 'three/examples/jsm/geometries/TextGeometry.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { TTFLoader } from './TTFLoader.local.js';
import { Font } from 'three/examples/jsm/loaders/FontLoader.js';
import { SVGLoader } from 'three/examples/jsm/loaders/SVGLoader.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';
window.THREE = Object.assign({}, THREE_CORE, {
  RoomEnvironment, RoundedBoxGeometry, TextGeometry, GLTFLoader, TTFLoader, Font, SVGLoader, Reflector,
  RectAreaLightUniformsLib, EffectComposer, RenderPass, UnrealBloomPass, OutputPass, ShaderPass, BokehPass,
  BufferGeometryUtils,
});
