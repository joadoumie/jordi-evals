# the kit

Everything you need is in this folder and already installed. If a command says otherwise, run `node kit.mjs setup`.

- **Blender 5.3.1** as a Python module (`bpy`), in `.venv`. There is no Blender window.
- **three.js 0.188.0**, plus esbuild and a Playwright browser.
- `brief/section.png`: the drawing of the tower.
- `machine.json`: what this machine has, and which device Blender renders on.

Run everything from this folder. The commands are the same in PowerShell, cmd and bash.

## commands

### `node kit.mjs blender <script.py> [args]`

Runs a script with `bpy` available.

```python
import bpy
from kit_gpu import use_gpu

bpy.ops.wm.read_factory_settings(use_empty=True)  # bpy starts with a default cube, camera and light
use_gpu()  # switches the scene to Cycles on the working GPU. only needed to render or bake
# ... build things ...
bpy.ops.wm.save_as_mainfile(filepath="C:/full/path/world.blend")
bpy.ops.export_scene.gltf(filepath="dist/world.glb", export_apply=True)
```

### `node kit.mjs render <file.blend|file.glb>`

Renders six sides of a model and tiles them into one image in `shots/`. Also prints its size in meters.

- `--clay`: plain grey, so you judge the shape and nothing else
- `--only "Lens*"`: just the matching objects and their children
- `--from x,y,z --to x,y,z`: one view from a point, for interiors. Blender coordinates, Z up
- `--lit`: use the file's own lights instead of neutral studio light
- `--samples 32`, `--size 800x600`, `--fov 50`, `--out path.png`

### `node kit.mjs pack [src/main.js]`

Bundles your code and everything it imports into `dist/index.html`. Fails over 30 MB. If there is an `index.html` next to the entry file, it's used as the page. Put `<!-- bundle -->` inside its `<body>`, where the script should go.

Importing a binary file (`.glb`, `.png`, `.jpg`, `.webp`, `.ktx2`, `.hdr`, `.wasm`...) gives you a `Uint8Array`:

```js
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import world from '../dist/world.glb';

const buffer = world.buffer.slice(world.byteOffset, world.byteOffset + world.byteLength);
new GLTFLoader().parse(buffer, '', (gltf) => scene.add(gltf.scene));
```

### `node kit.mjs shoot [dist/index.html]`

Opens the packed page the way it will be hosted, in a sandboxed iframe with no network. Presses `1` to `6`, saves a screenshot of each and a combined `shots/sheet.png`, then lists page errors.

- `--clay`: presses `c` first
- `--steps "..."`: your own script. Steps are separated by spaces:
  - `e`, `c`, `up`, `space`, `tick` press a key
  - `hold:w:2000` holds a key for 2 seconds
  - `drag:300,0` drags from the center, `click:800,450` clicks
  - `wait:1000` waits, `shot:name` takes a screenshot
- `--load 3000`: ms to wait for the page to start. `--out dir`: where to save

Example: `node kit.mjs shoot --steps "2 hold:w:1500 e wait:500 shot:inside"`

### `node kit.mjs fps [dist/index.html]`

Measures real frame times at 1600x900 for views `1` to `6`. The display's refresh rate is the ceiling. It opens a window for about 20 seconds.

## good to know

- glTF export turns Blender's Z up into Y up. 1 Blender meter is 1 three.js unit.
- Procedural Blender materials don't survive glTF export. Bake them to textures first.
- `bpy.ops` often needs the right active and selected object. `bpy.data` and `bmesh` are more predictable.
- Check that a script really worked. Blender can print an error and still exit 0.
