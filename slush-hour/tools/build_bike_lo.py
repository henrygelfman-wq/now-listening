import bpy,sys
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=sys.argv[1])
n=0
for o in list(bpy.data.objects):
    if 'Wheel' in o.name:bpy.data.objects.remove(o);continue
    if o.type!='MESH':continue
    a=len(o.data.polygons);bpy.context.view_layer.objects.active=o;o.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.mesh.remove_doubles(threshold=.0004);bpy.ops.object.mode_set(mode='OBJECT')
    m=o.modifiers.new('d','DECIMATE');m.ratio=max(.02,min(1,float(sys.argv[3])*(3 if 'Fork' in o.name else 4.5)));bpy.ops.object.modifier_apply(modifier='d')
    print('OBJ',o.name,a,len(o.data.polygons));n+=len(o.data.polygons)
print('TOTAL',n)
bpy.ops.export_scene.gltf(filepath=sys.argv[2],export_format='GLB',export_texcoords=False)
