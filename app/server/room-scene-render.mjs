// SPDX-License-Identifier: AGPL-3.0-only
// Shared CPU path. Sculta owns all geometry, including triangulation.
import { execFile } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';

const run = promisify(execFile);

export function studioSpec(scene, light) {
  const scale = 896 / Math.max(scene.width, scene.height);
  const { x, y, radius, direction, placement } = light;
  return {
    width: Math.round(scene.width * scale), height: Math.round(scene.height * scale),
    surfaces: scene.surfaces, light: { x, y, radius, direction, depth: placement?.depth },
  };
}

// Only numeric coordinates from validScene enter the local Sculta program.
export function studioRoom({width,height,surfaces,light},w=8) {
  const h=w*height/width;
  const lines=['units("m")', `backdrop=box(${w},${h},0.002,at=(${w/2},${-h/2},-0.001))`];
  for (const [i,{kind,points}] of surfaces.entries()) {
    const ys=points.map(p=>p.y);
    const y0=Math.min(...ys), y1=Math.max(...ys);
    // Stretch before tilting the floor so the front face projects back onto the drawn outline.
    const tilt=kind==='floor'?Math.atan2(1.6,h):0;
    const outline=points.map(p=>`(${(w*p.x).toFixed(8)},${(-h*p.y/Math.cos(tilt)).toFixed(8)})`);
    const depth=tilt || kind==='wall' ? .002 : Math.min(1.7,(y1-y0)*h*.6);
    const z=tilt ? .04-1.6*y0 : kind==='wall' ? .01 : .25+1.6*y1+depth*.25;
    const rotation=tilt?` | rot(${-tilt*180/Math.PI},0,0)`:'';
    lines.push(`part${i}=extrude2d([${outline.join(',')}],${-depth},0)${rotation} | move(0,0,${z})`);
  }
  const {x,y,radius,direction}=light;
  const position=[w*x,-h*y,light.depth===undefined?2.1+y:w*light.depth];
  const lamp={id:'light',position,radius:Math.max(.08,radius*w),energy:180+800*radius};
  if (direction!==null) {
    const a=direction*Math.PI/180;
    lamp.target=[position[0]+Math.sin(a),position[1]-Math.cos(a),position[2]-1];
  }
  return {source:lines.join('\n')+'\n',lamp,
    spec:{width,height,camera:[w/2,-h/2,16],span:w,samples:8,bounces:2,seed:7,threads:4}};
}

// Only called with validated v2 geometry. Keep the workshop and installed
// renderer on the same camera, projected planes, holes and emitter positions.
export function projectRoom(scene,resolution=1024) {
  const {span,distance}=scene.geometry.camera;
  const scale=resolution/Math.max(scene.width,scene.height);
  const width=Math.round(scene.width*scale),height=Math.round(scene.height*scale);
  const h=span*height/width;
  const spec={width,height,camera:[span/2,-h/2,distance],span,samples:40,bounces:3,threads:7,seed:0};
  const lines=['units("m")',`back=box(${span},${h},0.01,at=(${span/2},${-h/2},-0.03))`];
  const fixed=n=>n.toFixed(7);
  for(const [i,s] of scene.surfaces.entries()) {
    const x=s.axis==='x',dim=x?span:h;
    const coord=s.points.map(p=>p[s.axis]*dim);
    const min=Math.min(...coord),extent=Math.max(...coord)-min;
    const slope=span*(s.depth[1]-s.depth[0])/extent;
    const stretch=Math.hypot(1,slope);
    const angle=fixed(-Math.atan(slope)*180/Math.PI);
    const z=fixed(span*s.depth[0]-slope*min);
    // Stretch before tilting, so every front vertex projects back onto its input pixel.
    const path=ps=>'['+ps.map(p=>'('+fixed(p.x*span*(x?stretch:1))+','+fixed(-p.y*h*(x?1:stretch))+')').join(',')+']';
    const holes=s.holes.length?', holes=['+s.holes.map(path).join(',')+']':'';
    const rotation=slope?` | rot(${x?0:angle},${x?angle:0},0)`:'';
    const thickness=['wall','floor','ceiling'].includes(s.kind)?.01:Math.min(.11,Math.max(.018,extent*.09));
    lines.push(`part${i}=extrude2d(${path(s.points)},${fixed(-thickness)},0${holes})${rotation} | move(0,0,${z})`);
  }
  return {source:lines.join('\n')+'\n',spec};
}

export function emitter(scene,lamp) {
  const {span}=scene.geometry.camera;
  const a=lamp.anchor,h=span*scene.height/scene.width;
  const position=(p,z)=>[p.x*span,-p.y*h,z*span];
  const light={id:lamp.id,position:position(lamp,a.depth),energy:a.watts,radius:Math.max(.13,lamp.radius*span*.8)};
  if(a.target)light.target=position(a.target,a.target.z);
  if(['strip','under'].includes(a.type)) {
    light.end=position(a.end,a.depth);
    if(a.corner)light.corner=position(a.corner,a.depth);
  } else if(a.type==='backlight') {
    // The opaque front blocks the LEDs. Only their bounce from the wall
    // should be visible, with the whole perimeter on one dimmer.
    light.perimeter=[...a.shade,a.shade[0]].map(p=>position(p,a.depth));
  }
  return light;
}

// Sample both open rails and closed frames at uniform power per metre.
function lightPositions(lamp) {
  if(!lamp)return [];
  if(!lamp.end && !lamp.perimeter)return [lamp.position];
  const path=lamp.perimeter ?? [lamp.position,lamp.corner,lamp.end].filter(Boolean);
  const lengths=path.slice(1).map((b,i)=>Math.hypot(path[i][0]-b[0],path[i][1]-b[1]));
  const length=lengths.reduce((sum,n)=>sum+n,0);
  const count=Math.min(64,Math.max(8,Math.ceil(length/lamp.radius)));
  let segment=0, offset=0;
  return Array.from({length:count},(_,i)=>{
    const along=length*(i+.5)/count;
    while(along>offset+lengths[segment])offset+=lengths[segment++];
    const fraction=(along-offset)/lengths[segment];
    return path[segment].map((p,j)=>p+(path[segment+1][j]-p)*fraction);
  });
}

export async function prepareRoom(cwd, source, spec, signal, {sharp, sculta, jolteon}) {
  const { width, height, span, camera, samples, bounces, seed, threads } = spec;
  const commands = [];
  async function execute(cli, args, name) {
    commands.push([cli, ...args]);
    const { stdout, stderr } = await run(cli, args, {
      cwd, signal, timeout: 90000, maxBuffer: 2**21,
      env: { PATH: process.env.PATH, JOLTEON_THREADS: String(threads) },
    });
    await writeFile(join(cwd, name + '.log'), stdout + stderr);
  }
  await writeFile(join(cwd, 'room.sculta'), source);
  await execute(sculta,
    ['eval', '--strict', '--no-fs', '--scene', '--out', 'room.glb', 'room.sculta'], 'sculta');

  // Split Sculta's GLB into glTF + a single unchanged buffer shared by all lamps.
  const glb = await readFile(join(cwd, 'room.glb'));
  const end = 20 + glb.readUInt32LE(12);
  const doc = JSON.parse(glb.subarray(20, end));
  const binary = glb.subarray(end + 8);
  if (!doc.asset.extras.sculta_yup || doc.buffers.length !== 1 || doc.buffers[0].byteLength !== binary.length
    || !doc.meshes.length || doc.nodes.some(n => !n.extras.sculta.watertight)) throw Error('geometry');
  await writeFile(join(cwd, 'room.bin'), binary);
  doc.buffers[0].uri = 'room.bin';
  let triangles = 0;
  for (const mesh of doc.meshes) for (const p of mesh.primitives) {
    if (p.mode !== 4) throw Error('triangles');
    triangles += doc.accessors[p.indices].count / 3;
    p.material = 0;
  }
  doc.materials = [{ name: 'Diffuse', doubleSided: true,
    pbrMetallicRoughness: { baseColorFactor: [.62,.62,.62,1], metallicFactor: 0, roughnessFactor: 1 },
    extensions: { KHR_materials_specular: { specularFactor: 0 } } }];
  doc.extensionsUsed = ['KHR_materials_specular'];
  const scene = doc.scenes[doc.scene];
  scene.extras = { jolteon_world: [0,0,0], jolteon_cycles: { max_bounces: bounces } };
  const xmag = span / 2;
  doc.cameras = [{ type: 'orthographic', orthographic: { xmag, ymag: xmag * height / width, znear: .1, zfar: 1000 } }];
  // Sculta already exports metres, Y up. Convert only our Z-up camera and lamp.
  const children = [doc.nodes.length];
  doc.nodes.push({ camera: 0, translation: camera });
  scene.nodes.push(doc.nodes.length);
  doc.nodes.push({ matrix: [1,0,0,0, 0,0,-1,0, 0,1,0,0, 0,0,0,1], children });

  async function render(lamp) {
    const id = lamp ? lamp.id : 'dark';
    if (!/^[a-z][a-z0-9_-]*$/.test(id) || lamp && id==='dark') throw Error('lamp');
    const frame = structuredClone(doc);
    const positions=lightPositions(lamp);
    const parent=frame.nodes.at(-1);
    if(lamp) {
      frame.extensionsUsed.push('KHR_lights_punctual');
      frame.extensions = { KHR_lights_punctual: { lights: [] } };
    }
    for(const [i,translation] of positions.entries()) {
      const light = { name: id, type: lamp.target ? 'spot' : 'point', color: [1,1,1] };
      const node = { translation,
        extensions: { KHR_lights_punctual: { light: i } },
        extras: { jolteon_light_power: lamp.energy/positions.length, jolteon_light_radius: lamp.radius } };
      if (lamp.target) {
        const d = lamp.target.map((v, i) => v - lamp.position[i]);
        const q = [d[1], -d[0], 0, Math.hypot(...d) - d[2]];
        node.rotation = Math.hypot(...q) ? q.map(n => n / Math.hypot(...q)) : [1,0,0,0];
        const outerConeAngle = 64 * Math.PI / 180;
        light.spot = { outerConeAngle, innerConeAngle: outerConeAngle * (1 - .77) };
      }
      parent.children.push(frame.nodes.length);
      frame.nodes.push(node);
      frame.extensions.KHR_lights_punctual.lights.push(light);
    }
    await writeFile(join(cwd, id + '.gltf'), JSON.stringify(frame));
    const script = [
      'import("' + id + '.gltf")',
      `render(engine="pt", res=(${width},${height}), spp=${lamp ? samples : 1}, adaptive=0, bounces=${bounces}, seed=${seed}, tone="standard", ev=0, auto_ev=false, denoise="off", bloom=0, dispersion=0)`,
    ];
    await writeFile(join(cwd, id + '.jolt'), script.join('\n') + '\n');
    // Cropped furniture and the black control are intentional. Check the pixels ourselves.
    await execute(jolteon,
      ['eval', id + '.jolt', '--backend', 'cpu', '--no-strict', '--out', id + '.png'], id);
    const { data, info } = await sharp(join(cwd, id + '.png')).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (info.width !== width || info.height !== height || info.channels !== 3) throw Error('pass');
    const gray = Buffer.alloc(width * height);
    for (let i = 0; i < gray.length; i++) {
      const value = data[3*i];
      if (value !== data[3*i+1] || value !== data[3*i+2]) throw Error('neutral');
      gray[i] = value;
    }
    if (gray.some(v => v > 0) !== Boolean(lamp)) throw Error('exposure');
    return sharp(gray, { raw: { width, height, channels: 1 } }).toColourspace('b-w').png().toBuffer();
  }
  return { render, commands, meshes: doc.meshes.length, triangles, generator: doc.asset.generator };
}
