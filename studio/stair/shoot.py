# Renders frames, skipping any already done, so a stopped run can carry on:
#   python shoot.py <work folder> 1,2,3 <width> <samples> <output folder>/
import bpy, sys, time, os
WORK, *a = sys.argv[1:]
bpy.ops.wm.open_mainfile(filepath=os.path.abspath(WORK) + '/stair.blend')
sc = bpy.context.scene
sc.render.resolution_x = int(a[1])
sc.render.resolution_y = round(int(a[1]) * 816 / 1920 / 2) * 2
sc.cycles.use_animated_seed = True
sc.cycles.samples = int(a[2])
sc.render.image_settings.file_format = 'PNG'
sc.render.image_settings.color_depth = '16'
sc.render.image_settings.compression = 40
sc.render.use_persistent_data = True
for f in map(int, a[0].split(',')):
    sc.render.filepath = f'{a[3]}{f:04d}.png'
    if os.path.exists(sc.render.filepath): continue
    t = time.time()
    sc.frame_set(f)
    bpy.ops.render.render(write_still=True)
    print('frame', f, round(time.time() - t, 1), 's', flush=True)
