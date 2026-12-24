# Pasa los sonidos a MP3 (lo entienden el iPhone, Android y la compu) con el codificador que trae Blender.
# Uso: blender -b --factory-startup -P arte/sonidos/a-mp3.py -- <entrada.wav> <salida.mp3> <kbps> [<entrada> <salida> <kbps> ...]
import bpy, os, sys

args = sys.argv[sys.argv.index('--') + 1:]
s = bpy.context.scene
s.render.fps, s.render.fps_base = 100, 1.0  # cuadros de 10 ms: el corte del final queda en el silencio
s.render.ffmpeg.audio_mixrate = 48000
s.render.ffmpeg.audio_channels = 'STEREO'
editor = s.sequence_editor_create()
for entrada, salida, kbps in zip(args[0::3], args[1::3], args[2::3]):
    tira = editor.strips.new_sound('sonido', os.path.abspath(entrada), 1, 1)
    s.frame_start, s.frame_end = 1, max(1, int(tira.duration))
    os.makedirs(os.path.dirname(os.path.abspath(salida)), exist_ok=True)
    bpy.ops.sound.mixdown(filepath=os.path.abspath(salida), check_existing=False, container='MP3', codec='MP3', bitrate=int(kbps), format='S16')
    print('MP3', os.path.basename(salida), os.path.getsize(salida) // 1024, 'KB')
    editor.strips.remove(tira)
