# -*- coding: utf-8 -*-
"""
El estallido de agua del cartel "¡Riego hecho!", en 3D (Blender 5, Cycles).

  blender -b --factory-startup -P arte/riego/splash.py -- --salida <carpeta> [--quieto 1200] [--cuadros 460] [--gotas 130]
  node arte/riego/juntar.mjs <carpeta>      → src/assets/riego/

  --quieto: el estallido ya abierto, de ese ancho en píxeles · --cuadros: cómo se abre, cuadro por cuadro ·
  --gotas: las gotas sueltas que salen volando

El agua se modela con distancias (una lámina con borde grueso, lenguas que salen del borde y gotas sueltas, todo
fundido como un líquido) y se renderiza como agua: refracción, reflejos y color según el espesor.
Medidas: 1 unidad = 25 r (r es el 1 % del ancho del cartel). El centro del dibujo es el centro del estallido.
"""
import argparse
import math
import os
import sys
import time

import bpy
import numpy as np
import openvdb as vdb

ANCHO, ALTO = 4.6, 6.2     # lo que ve la cámara, en unidades: 115 r por 155 r (igual que .rie-agua en riego.css)
CUADROS, POR_SEGUNDO = 12, 30   # los 0,4 segundos desde que pega (igual que rie-abre en riego.css)
LEJOS = 8.0                # distancia de la cámara: cuanto más cerca, más se agrandan las puntas que vienen hacia uno
TAU = math.tau


def dado(semilla):
    return np.random.default_rng(semilla)


def suave(a, b, k):
    """Unión de dos cuerpos que se funden como líquido (k: cuánto se estiran para juntarse)."""
    h = np.maximum(k - np.abs(a - b), 0.0) / k
    return np.minimum(a, b) - h * h * k * 0.25


def paso(x, a, b):
    t = min(max((x - a) / (b - a), 0.0), 1.0)
    return t * t * (3 - 2 * t)


# ------------------------------------------------------------------------------------------------------------------
# La forma
# ------------------------------------------------------------------------------------------------------------------
# lenguas: ángulo (0 = derecha, 90 = arriba), largo desde el borde, ancho de la base, cuánto viene hacia la cámara,
# tamaño de la gota de la punta y cuánto se curva
LENGUAS = [
    (97, 1.16, 0.23, 0.40, 0.220, 0.10), (74, 0.44, 0.16, 0.60, 0.120, -0.35), (121, 0.72, 0.19, 0.50, 0.160, 0.30),
    (54, 1.06, 0.22, 0.38, 0.195, 0.05), (141, 0.66, 0.21, 0.40, 0.185, -0.35), (24, 0.38, 0.19, 0.45, 0.150, 0.45),
    (168, 0.26, 0.17, 0.55, 0.105, 0.2), (190, 0.38, 0.18, 0.42, 0.150, -0.35), (-11, 0.30, 0.18, 0.45, 0.125, -0.3),
    (-35, 0.58, 0.20, 0.36, 0.175, 0.35), (223, 0.62, 0.20, 0.36, 0.180, -0.30), (-59, 0.30, 0.16, 0.45, 0.110, 0.2),
    (249, 0.46, 0.17, 0.42, 0.135, 0.25), (-80, 0.98, 0.21, 0.30, 0.205, 0.12),
]
RADIO = (1.50, 1.32)       # la lámina: medio ancho y medio alto
BURBUJAS = [(-1.00, -0.62, 0.070), (-0.82, -0.80, 0.042), (-1.12, -0.44, 0.034), (0.98, 0.42, 0.058), (1.08, 0.24, 0.036),
            (0.62, -0.92, 0.050), (0.80, -0.78, 0.032), (-0.62, 0.86, 0.042), (-0.78, 0.76, 0.027)]


def resorte(t, frena, vaiven):
    """De 0 a 1, rápido al principio, se pasa un poco y vuelve."""
    return 0.0 if t <= 0 else 1 - math.exp(-t / frena) * math.cos(vaiven * t)


def orilla(th):
    """Cuánto se aparta la orilla de un óvalo perfecto."""
    return 1 + 0.050 * np.cos(2 * th + 0.9) + 0.040 * np.cos(3 * th + 0.7) + 0.022 * np.cos(5 * th + 2.1)


def cuenco(u, alto=0.30):
    """La lámina se levanta hacia la cámara cerca de la orilla."""
    return alto * np.maximum(u, 0) ** 3


def modelo(vox, t=9.0, fase=0.0):
    """La distancia al agua en cada punto de una grilla (negativa adentro). t: segundos desde que pega; fase: cómo están las ondas."""
    x0, x1, y0, y1, z0, z1 = -2.35, 2.35, -3.05, 3.05, -0.45, 1.5
    abre = max(resorte(t, 0.105, 9.0), 0.05)              # la lámina
    corona = 1 + 2.2 * math.exp(-t / 0.075)               # al pegar, el agua salta hacia la cámara; después se aplasta
    alto = 0.30 * min(corona, 0.75 / 0.30)
    xs = np.arange(x0, x1, vox, dtype=np.float32)
    ys = np.arange(y0, y1, vox, dtype=np.float32)
    zs = np.arange(z0, z1, vox, dtype=np.float32)
    X, Y = np.meshgrid(xs, ys, indexing='ij')
    sx, sy = RADIO[0] * abre, RADIO[1] * abre
    th = np.arctan2(Y / sy, X / sx)
    u = np.hypot(X / sx, Y / sy) / orilla(th)
    R = (np.hypot(X, Y) + 1e-6) / np.maximum(u, 1e-3)      # hasta dónde llega la orilla en esa dirección
    grosor = 0.155 + 0.018 * np.cos(3 * th + 1.0) + 0.016 * np.cos(4 * th)
    grosor = grosor * (1 + 0.07 * fase * np.sin(3 * th + 0.8))
    s = np.clip((u - 0.42) / 0.58, 0, 1)
    grosor = grosor * min(0.45 + 0.55 * abre, 1.1)
    fino = 0.10 + (grosor - 0.10) * s * s * (3 - 2 * s)    # engorda de a poco: sin escalón, sin raya
    # las ondas del golpe y un mar de fondo
    ondas = (0.020 + 0.05 * math.exp(-t / 0.12)) * np.cos(u * 17.0 - 1.2 - 20 * min(t, 0.5) - 2.6 * fase) * np.clip(1 - u, 0, 1) * np.clip(u * 3, 0, 1)
    ondas = ondas + 0.013 * np.sin(3.1 * X + 1.7 * Y + 0.6 + 2.2 * fase) * np.cos(2.3 * Y - 1.4 * X - 1.5 * fase) * np.clip(1.1 - u, 0, 1)
    zz = zs[None, None, :]
    medio = cuenco(np.minimum(u, 1), alto)[:, :, None]
    afuera = ((u - 1) * R)[:, :, None]
    lamina = np.maximum(np.abs(zz - medio - ondas[:, :, None]) - fino[:, :, None], afuera)
    borde = np.sqrt(afuera ** 2 + (zz - medio) ** 2) - grosor[:, :, None]
    d = np.minimum(lamina, borde)

    def caja(p, q, m):
        i = [max(int((min(p[k], q[k]) - m - o) / vox), 0) for k, o in enumerate((x0, y0, z0))]
        j = [int((max(p[k], q[k]) + m - o) / vox) + 1 for k, o in enumerate((x0, y0, z0))]
        return slice(i[0], j[0]), slice(i[1], j[1]), slice(i[2], j[2])

    def tramo(p, q, a, b, k):
        """Un cono de puntas redondas de p a q, fundido con lo que ya hay (k negativo: se lo saca, para las burbujas)."""
        c = caja(p, q, max(a, b) + abs(k) + 0.05)
        gx, gy, gz = xs[c[0]][:, None, None], ys[c[1]][None, :, None], zs[c[2]][None, None, :]
        if not (gx.size and gy.size and gz.size):
            return
        v = np.subtract(q, p)
        l2 = float(v @ v) + 1e-9
        s = np.clip(((gx - p[0]) * v[0] + (gy - p[1]) * v[1] + (gz - p[2]) * v[2]) / l2, 0, 1)
        e = np.sqrt((gx - p[0] - s * v[0]) ** 2 + (gy - p[1] - s * v[1]) ** 2 + (gz - p[2] - s * v[2]) ** 2) - (a + (b - a) * s)
        d[c] = suave(d[c], e, k) if k > 0 else np.maximum(d[c], -e)

    def borde_en(a):
        """El centro del borde grueso en esa dirección."""
        c, e = math.cos(a), math.sin(a)
        r = float(orilla(math.atan2(e / sy, c / sx))) / math.hypot(c / sx, e / sy)
        return np.array([c * r, e * r, alto])

    rng = dado(11)
    for i_l, (ang, largo_f, ancho, sube, punta_f, curva) in enumerate(LENGUAS):
        azar = [rng.random() for _ in range(8)]
        # cada lengua arranca un pelo después que la otra y se estira de más antes de acomodarse
        sale_en = 0.012 + 0.035 * azar[7]
        k = max(resorte(t - sale_en, 0.120, 7.6), 0.0)
        largo = largo_f * k
        punta = punta_f * (0.55 + 0.45 * min(k, 1.0))
        sube = sube * (1 + 1.5 * math.exp(-t / 0.10))
        ancho = ancho * (0.6 + 0.4 * min(abre, 1.0))
        a = math.radians(ang)
        ca, sa = math.cos(a), math.sin(a)
        en = lambda gr: borde_en(math.radians(gr))
        base = en(ang) * np.array([1.04, 1.04, 1.0])
        sale = np.array([ca, sa, sube])
        sale /= np.linalg.norm(sale)
        dobla = np.array([-sa, ca, 0]) * curva * 0.42 + np.array([0, -0.16, 0])
        n = 12
        pts = []
        for i in range(n + 1):
            s = i / n
            p = base + sale * (largo + 0.05) * s + dobla * s * s * largo
            # ancha en la base, fina en el cuello y con una gota en la punta
            g = min((ancho - 0.06) * (1 - s) ** 2.0 + 0.028 + 0.034 * s, 0.128 + 0.4 * s) + (punta - 0.062) * math.exp(-(((s - 1) * largo / (punta * 0.80)) ** 2))
            pts.append((p, g))
        # la membrana: el agua que sube desde los costados hacia la lengua
        for lado in (-1, 1) if largo_f > 0.5 and k > 0.35 else ():
            costado = 8.5 + 26 * ancho
            tramo(en(ang + lado * costado) * np.array([1.03, 1.03, 1.0]), pts[3][0], 0.085, 0.055, 0.16)
            tramo(en(ang + lado * costado * 0.5) * np.array([1.04, 1.04, 1.0]), pts[4][0], 0.09, 0.05, 0.14)
        for (p, g), (q, h) in zip(pts, pts[1:]):
            tramo(p, q, g, h, 0.17 if g > 0.10 else 0.07)
        # la gota que se acaba de soltar, y a veces otra más chica: se despegan cuando la lengua ya se estiró
        va = pts[-1][0] - pts[-3][0]
        va /= np.linalg.norm(va) + 1e-9
        suelta = min(max((t - sale_en - 0.07) / 0.16, 0), 1)
        suelta = 1 - (1 - suelta) ** 2
        lejos = punta
        for j in range(2 if largo_f > 0.55 else 1):
            g = punta * (0.40 + 0.34 * azar[j]) * (0.55 if j else 1)
            lejos += (g + 0.06 + 0.15 * azar[2 + j]) * (2.1 * suelta - 1.1)
            p = pts[-1][0] + va * lejos + np.array([0, -0.05, 0]) * suelta + np.array([-sa, ca, 0]) * (azar[4 + j] - 0.5) * 0.16 * suelta
            if abs(p[0]) + g < 1.98 and abs(p[1]) + g < 2.62:   # que entre en el cuadro, con su sombra
                tramo(p, p + va * g * 0.40, g, g * 0.88, 0.05)
            lejos += g * suelta
    for x, y, g in BURBUJAS if t > 0.2 else ():
        x, y = x * abre, y * abre
        u0 = math.hypot(x / sx, y / sy)
        tramo(np.array([x, y, float(cuenco(u0, alto))]), np.array([x, y, float(cuenco(u0, alto)) + 1e-3]), g, g, -0.02)
    return d, (x0, y0, z0)


def malla(d, origen, vox, nombre='agua'):
    grid = vdb.FloatGrid(3 * vox)
    grid.copyFromArray(np.clip(d, -3 * vox, 3 * vox))
    puntos, _, caras = grid.convertToPolygons(isovalue=0.0, adaptivity=0.0)
    me = bpy.data.meshes.new(nombre)
    n, c = len(puntos), len(caras)
    me.vertices.add(n)
    me.vertices.foreach_set('co', (puntos.astype(np.float32) * vox + np.array(origen, np.float32)).ravel())
    me.loops.add(4 * c)
    me.loops.foreach_set('vertex_index', caras[:, ::-1].astype(np.int32).ravel())
    me.polygons.add(c)
    me.polygons.foreach_set('loop_start', np.arange(0, 4 * c, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.shade_smooth()
    ob = bpy.data.objects.new(nombre, me)
    bpy.context.scene.collection.objects.link(ob)
    alisa = ob.modifiers.new('alisa', 'SMOOTH')
    alisa.factor, alisa.iterations = 0.5, 4
    return ob


# ------------------------------------------------------------------------------------------------------------------
# La luz y el agua
# ------------------------------------------------------------------------------------------------------------------
def rgb(h):
    v = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in v)


def escena(ancho_px, muestras):
    sc = bpy.context.scene
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o)
    sc.render.engine = 'CYCLES'
    pr = bpy.context.preferences.addons['cycles'].preferences
    try:
        pr.compute_device_type = 'OPTIX'
        pr.get_devices()
        for dv in pr.devices:
            dv.use = dv.type == 'OPTIX'
        sc.cycles.device = 'GPU'
    except Exception:
        pass
    sc.cycles.samples = muestras
    sc.cycles.use_denoising = True
    sc.cycles.max_bounces = 14
    sc.cycles.transmission_bounces = 12
    sc.cycles.glossy_bounces = 6
    sc.cycles.caustics_refractive = sc.cycles.caustics_reflective = True
    sc.cycles.sample_clamp_indirect = 6
    sc.render.film_transparent = True
    sc.render.resolution_x = ancho_px
    sc.render.resolution_y = round(ancho_px * ALTO / ANCHO)
    sc.render.resolution_percentage = 100
    sc.render.image_settings.file_format = 'PNG'
    sc.render.image_settings.color_mode = 'RGBA'
    sc.view_settings.view_transform = 'Standard'
    cam = bpy.data.cameras.new('camara')
    cam.sensor_fit = 'VERTICAL'
    cam.angle_y = 2 * math.atan(ALTO / 2 / LEJOS)
    ob = bpy.data.objects.new('camara', cam)
    ob.location = (0, 0, LEJOS)
    sc.collection.objects.link(ob)
    sc.camera = ob
    return sc


def mundo(sc):
    """Lo que el agua refracta y refleja: celeste atrás (lo que se ve a través) y paneles de luz adelante (los brillos)."""
    w = bpy.data.worlds.new('estudio')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    sal = N('ShaderNodeOutputWorld')
    fondo = N('ShaderNodeBackground')
    L(fondo.outputs[0], sal.inputs[0])
    co = N('ShaderNodeTexCoord')
    sep = N('ShaderNodeSeparateXYZ')
    L(co.outputs['Generated'], sep.inputs[0])

    def cuenta(op, a, b=None, c=None):
        m = N('ShaderNodeMath')
        m.operation = op
        for i, v in enumerate((a, b, c)):
            if v is None:
                continue
            if isinstance(v, (int, float)):
                m.inputs[i].default_value = v
            else:
                L(v, m.inputs[i])
        return m.outputs[0]

    def rampa(v, paradas):
        r = N('ShaderNodeValToRGB')
        r.color_ramp.interpolation = 'EASE'
        e = r.color_ramp.elements
        while len(e) < len(paradas):
            e.new(0.5)
        for el, (p, col) in zip(e, paradas):
            el.position = p
            el.color = (*rgb(col), 1)
        L(v, r.inputs[0])
        return r.outputs[0]

    x, y, z = sep.outputs
    # atrás: más claro arriba, más hondo abajo
    atras = rampa(cuenta('MULTIPLY_ADD', y, 0.5, 0.5), [(0.0, '#0F66AC'), (0.35, '#1782BE'), (0.60, '#1F9FD3'), (1.0, '#5FDCF1')])
    adelante = rampa(cuenta('MULTIPLY_ADD', y, 0.5, 0.5), [(0.0, '#1573B4'), (0.45, '#2BB2DD'), (0.70, '#71E6F3'), (1.0, '#E9FDFF')])
    mez = N('ShaderNodeMix')
    mez.data_type = 'RGBA'
    L(cuenta('MULTIPLY_ADD', z, 2.5, 0.5), mez.inputs[0])
    mez.clamp_factor = True
    L(atras, mez.inputs[6])
    L(adelante, mez.inputs[7])

    def panel(dx, dy, dz, tam, blando, fuerza):
        """Un panel de luz redondo en esa dirección."""
        n = math.sqrt(dx * dx + dy * dy + dz * dz)
        p = cuenta('ADD', cuenta('ADD', cuenta('MULTIPLY', x, dx / n), cuenta('MULTIPLY', y, dy / n)), cuenta('MULTIPLY', z, dz / n))
        mr = N('ShaderNodeMapRange')
        mr.interpolation_type = 'SMOOTHSTEP'
        L(p, mr.inputs[0])
        mr.inputs[1].default_value = math.cos(math.radians(tam + blando))
        mr.inputs[2].default_value = math.cos(math.radians(tam))
        mr.inputs[3].default_value = 0
        mr.inputs[4].default_value = fuerza
        return mr.outputs[0]

    luces = cuenta('ADD', panel(-0.55, 0.85, 0.80, 11, 2, 40), panel(0.80, 0.45, 0.9, 5.5, 2, 26))
    luces = cuenta('ADD', luces, panel(-0.15, 0.95, 0.35, 6, 2, 26))
    blanco = N('ShaderNodeMix')
    blanco.data_type = 'RGBA'
    blanco.blend_type = 'ADD'
    blanco.inputs[0].default_value = 1
    L(mez.outputs[2], blanco.inputs[6])
    cl = N('ShaderNodeCombineColor')
    for i in range(3):
        L(luces, cl.inputs[i])
    L(cl.outputs[0], blanco.inputs[7])
    L(blanco.outputs[2], fondo.inputs[0])
    fondo.inputs[1].default_value = 1.0


def fondo_pileta(sc):
    """Lo que se ve a través del agua (la cámara no lo ve directo): celeste con las redes de luz de una pileta."""
    bpy.ops.mesh.primitive_plane_add(size=9, location=(0, 0, -0.75))
    ob = bpy.context.object
    ob.visible_camera = ob.visible_shadow = ob.visible_glossy = False
    m = bpy.data.materials.new('pileta')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    sal, em = N('ShaderNodeOutputMaterial'), N('ShaderNodeEmission')
    L(em.outputs[0], sal.inputs[0])
    co = N('ShaderNodeTexCoord')
    # el color: claro arriba al medio, más hondo hacia abajo y afuera
    gr = N('ShaderNodeVectorMath')
    gr.operation = 'DISTANCE'
    L(co.outputs['Object'], gr.inputs[0])
    gr.inputs[1].default_value = (-0.25, 0.75, 0)
    esc = N('ShaderNodeMath')
    esc.operation = 'MULTIPLY'
    esc.inputs[1].default_value = 1 / 3.4
    L(gr.outputs['Value'], esc.inputs[0])
    ra = N('ShaderNodeValToRGB')
    ra.color_ramp.interpolation = 'EASE'
    el = ra.color_ramp.elements
    el.new(0.4), el.new(0.7)
    for e, (p, c) in zip(el, [(0.0, '#8DF0FA'), (0.38, '#4AD6F0'), (0.68, '#24ABDD'), (1.0, '#0F78BC')]):
        e.position, e.color = p, (*rgb(c), 1)
    L(esc.outputs[0], ra.inputs[0])
    # las redes de luz: los bordes de unas celdas, torcidos
    ru = N('ShaderNodeTexNoise')
    ru.inputs['Scale'].default_value = 1.1
    L(co.outputs['Object'], ru.inputs['Vector'])
    mz = N('ShaderNodeMix')
    mz.data_type = 'RGBA'
    mz.blend_type = 'LINEAR_LIGHT'
    mz.inputs[0].default_value = 0.35
    L(co.outputs['Object'], mz.inputs[6])
    L(ru.outputs['Color'], mz.inputs[7])
    vo = N('ShaderNodeTexVoronoi')
    vo.feature = 'DISTANCE_TO_EDGE'
    vo.voronoi_dimensions = '4D'      # la cuarta medida es el tiempo: las redes se mueven
    vo.inputs['Scale'].default_value = 1.35
    L(mz.outputs[2], vo.inputs['Vector'])
    ve = N('ShaderNodeMapRange')
    ve.interpolation_type = 'SMOOTHERSTEP'
    ve.inputs[1].default_value, ve.inputs[2].default_value = 0.0, 0.16
    ve.inputs[3].default_value, ve.inputs[4].default_value = 0.42, 0.0
    L(vo.outputs['Distance'], ve.inputs[0])
    # en las gotas los rayos llegan torcidos y las redes se verían como una cáscara rota: ahí no van
    ge = N('ShaderNodeNewGeometry')
    sp = N('ShaderNodeSeparateXYZ')
    L(ge.outputs['Incoming'], sp.inputs[0])
    de = N('ShaderNodeMapRange')
    de.interpolation_type = 'SMOOTHSTEP'
    de.inputs[1].default_value, de.inputs[2].default_value = 0.80, 0.96
    L(sp.outputs[2], de.inputs[0])
    po = N('ShaderNodeMath')
    po.operation = 'MULTIPLY'
    L(ve.outputs[0], po.inputs[0])
    L(de.outputs[0], po.inputs[1])
    cl = N('ShaderNodeMix')
    cl.data_type = 'RGBA'
    L(po.outputs[0], cl.inputs[0])
    L(ra.outputs[0], cl.inputs[6])
    cl.inputs[7].default_value = (*rgb('#E4FCFF'), 1)
    L(cl.outputs[2], em.inputs[0])
    ob.data.materials.append(m)
    return vo.inputs['W']


def agua():
    m = bpy.data.materials.new('agua')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    N, L = nt.nodes.new, nt.links.new
    sal = N('ShaderNodeOutputMaterial')
    v = N('ShaderNodeBsdfGlass')
    v.inputs['IOR'].default_value = 1.33
    v.inputs['Roughness'].default_value = 0.0
    v.inputs['Color'].default_value = (1, 1, 1, 1)
    L(v.outputs[0], sal.inputs['Surface'])
    a = N('ShaderNodeVolumeAbsorption')
    a.inputs['Color'].default_value = (*rgb('#39C9E7'), 1)
    a.inputs['Density'].default_value = 0.7
    L(a.outputs[0], sal.inputs['Volume'])
    return m


# las gotas que salen volando: hacia dónde se estiran (en grados), cuánto y qué tan gordas
GOTAS = [(20, 0.06, 0.40), (90, 0.26, 0.36), (45, 0.30, 0.35), (135, 0.30, 0.35)]


def gota(vox, angulo, estira, gorda):
    """Un huevo de agua, con una panza que lo deforma apenas."""
    xs = np.arange(-0.75, 0.75, vox, dtype=np.float32)
    x, y, z = np.meshgrid(xs, xs, xs, indexing='ij')
    a = math.radians(angulo)
    ux, uy = math.cos(a), math.sin(a)
    s = np.clip((x * ux + y * uy + estira) / (2 * estira), 0, 1)
    p = estira * (2 * s - 1)
    d = np.sqrt((x - ux * p) ** 2 + (y - uy * p) ** 2 + z ** 2) - gorda * (0.72 + 0.28 * np.cos((s - 0.62) * 2.4))
    panza = np.sqrt((x + uy * 0.10) ** 2 + (y - ux * 0.10) ** 2 + z ** 2) - gorda * 0.92
    return suave(d, panza, 0.25), (-0.75, -0.75, -0.75)


def render(sc, archivo, ancho, muestras, cuadrado=False):
    sc.cycles.samples = muestras
    sc.render.resolution_x = ancho
    sc.render.resolution_y = ancho if cuadrado else round(ancho * ALTO / ANCHO)
    sc.render.filepath = archivo
    bpy.ops.render.render(write_still=True)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument('--salida', required=True)
    ap.add_argument('--quieto', type=int, default=0)
    ap.add_argument('--cuadros', type=int, default=0)
    ap.add_argument('--gotas', type=int, default=0)
    ap.add_argument('--desde', type=int, default=0, help='primer cuadro (para repartir el trabajo entre varios Blender)')
    ap.add_argument('--hasta', type=int, default=CUADROS)
    ap.add_argument('--muestras', type=int, default=128)
    ap.add_argument('--vox', type=float, default=0.0125)
    o = ap.parse_args(args)
    os.makedirs(o.salida, exist_ok=True)
    t0 = time.time()
    sc = escena(512, o.muestras)
    mundo(sc)
    redes = fondo_pileta(sc)
    mat = agua()

    def cuerpo(vox, t, fase=0.0):
        redes.default_value = 0.30 * fase
        ob = malla(*modelo(vox, t, fase), vox)
        ob.data.materials.append(mat)
        return ob

    if o.quieto:
        # dos veces, con las ondas y las redes de luz en otro lugar: al pasar de una a otra el agua parece moverse
        for nombre, fase in (('quieto', 0.0), ('quieto_b', 1.0)):
            ob = cuerpo(o.vox, 9.0, fase)
            render(sc, os.path.join(o.salida, f'{nombre}.png'), o.quieto, o.muestras)
            bpy.data.objects.remove(ob)
        print(f'QUIETO en {time.time() - t0:.1f} s')
    for i in range(o.desde, o.hasta if o.cuadros else 0):
        ob = cuerpo(max(o.vox, 0.016), (i + 0.6) / POR_SEGUNDO)
        render(sc, os.path.join(o.salida, f'cuadro_{i:02d}.png'), o.cuadros, max(o.muestras // 2, 48))
        bpy.data.objects.remove(ob)
    if o.gotas:
        sc.camera.data.angle_y = 2 * math.atan(0.62 / LEJOS)
        for i, forma in enumerate(GOTAS):
            ob = malla(*gota(o.vox, *forma), o.vox)
            ob.data.materials.append(mat)
            render(sc, os.path.join(o.salida, f'gota_{i}.png'), o.gotas, o.muestras, cuadrado=True)
            bpy.data.objects.remove(ob)
    print(f'LISTO en {time.time() - t0:.1f} s')


main()
