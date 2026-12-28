const fs = require('fs'),
  read = (n) => fs.readFileSync(n, 'utf8');
process.chdir(__dirname);
// First, because it also regenerates ascii-3d.js and ascii-decoders.js from the engine sources.
const kernel = require('./build-engine.cjs');
let scene = read('cosmos.frag')
  .split('// RGBA8')[0]
  .replace('vec2(1.,1.777778)', 'vec2(max(1.,aspect),max(1.,1./aspect))')
  .replace('uniform float t;', 'uniform float t,aspect;')
  .replace('rot(-.32+.59*k)', 'rot(-.32+.59*k-.15*step(1.01,aspect))')
  .replace('c=hole(', 'if(aspect>1.)size*=.86; c=hole(')
  .replace('1.-.32*r*r', 'max(.0,1.-.32*r*r)');
fs.writeFileSync(
  '../ASCII Studio.html',
  read('index.html')
    .replace('/*CSS*/', () => read('studio.css'))
    .replace('/*ENGINE*/', () => read('ascii-3d.js') + '\n' + read('ascii-decoders.js'))
    .replace('/*MEDIA*/', () => read('node_modules/mediabunny/dist/bundles/mediabunny.min.cjs'))
    .replace(
      '/*CODE*/',
      () =>
        'const space=' +
        JSON.stringify(scene) +
        ';\n' +
        ('const coastShader='+JSON.stringify(read('coast.frag'))+';\n')+('const stageShader='+JSON.stringify(read('stage.frag'))+';\n')+kernel+'\n'+['traveler.js','observatory.js','coast.js','stage.js','gpu.js','mesh.js'].map(read).join('\n') +
        '\n' +
        'const segmentationCode=' +
        JSON.stringify(
          read('node_modules/onnxruntime-web/dist/ort.wasm.min.js') + '\n' + read('segment-worker.js'),
        ).replaceAll('</', '<\\/') +
        ';\n' +
        'const wasm64="' +
        fs.readFileSync('node_modules/onnxruntime-web/dist/ort-wasm-simd.wasm').toString('base64') +
        '",net64="' +
        fs.readFileSync('u2netp.onnx').toString('base64') +
        '",face64="' +
        fs.readFileSync('yunet.onnx').toString('base64') +
        '";\n' +
        read('photo.js') +
        '\n' +
        ['ui.js', 'motion.js', 'camera.js', 'cast.js', 'vector.js'].map(read).join('\n') +
        '\n' +
        read('studio.js') +
        '\n' +
        read('export.js'),
    )
    .replace('COAST_AUDIO', () => fs.readFileSync('coast.mp3').toString('base64'))
    .replace('AUDIO_DATA', () => fs.readFileSync('orbit.mp3').toString('base64')),
);
// The same page as one Windows program.
require('./build-app.cjs');
