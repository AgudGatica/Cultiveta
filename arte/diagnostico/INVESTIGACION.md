# Qué le pasa a la planta: la investigación detrás del diagnóstico

Hecha el 24 de diciembre de 2026. De acá salen los textos de `src/data/plantProblems/` y lo que se le explica a la IA.
Se leyeron unos 60 artículos científicos completos, guías de extensión universitaria y material del INTA. Las letras entre
corchetes remiten a la lista de fuentes del final.

## Cómo se usa

| Archivo | Qué tiene |
|---|---|
| `src/data/plantProblems/` | La base: 57 problemas (y cosas normales que asustan), con señas, causas, con qué se confunden y qué hacer |
| `src/data/plantProblemPhotos.ts` | El índice de fotos, con el crédito de cada una (lo escribe `recortar.mjs`) |
| `src/assets/diagnostico/` | Las fotos recortadas que ve la persona |
| `public/diagnostico/lamina-N.jpg` | Las láminas con rótulo que recibe la IA para comparar. La última es la de flores, y para «¿es macho?» va solo esa |
| `arte/diagnostico/fotos.mjs` | Qué foto, qué recorte y qué hay que mirar |
| `arte/diagnostico/fuentes.mjs` | Quién sacó cada foto y con qué licencia |
| `arte/diagnostico/originales/` | Los originales (70 MB, no van a git: se bajan de nuevo con `bajar.mjs`) |

Para sumar una foto: agregarla en `fotos.mjs` y su fuente en `fuentes.mjs`, correr `node arte/diagnostico/recortar.mjs` y
mirar el recorte.

## La regla de las fotos

Solo entran fotos con licencia libre que deja usarlas en una app paga y recortarlas: CC BY, CC BY-SA, CC0 y dominio público,
siempre nombrando a quien la sacó. Quedaron afuera las que dicen **NC** (no comercial: Cultiveta IA va a ser paga), las **ND**
(no se pueden recortar) y todas las que tienen derechos reservados (guías de Ontario, Purdue, Utah, Cornell, e-GRO, libro de
La Plata, GrowWeedEasy, Royal Queen, etc.): esas se leyeron, pero no se copian.

Artículos descartados por licencia NC o ND: PMC10288908, PMC11369300, PMC11659179, PMC12699039, PMC12748683, PMC12855589.
De PMC6811654 no se usan los paneles 1E, 2A, 2D, 2E, 2G y 3A (son prestados).

## Cómo se diagnostica bien

1. **Dónde empieza.** Lo que la planta puede mover de una hoja a otra (nitrógeno, fósforo, potasio, magnesio) se nota primero
   **abajo**, en las hojas viejas. Lo que no puede mover (calcio, hierro, manganeso, zinc, cobre, boro) se nota **arriba**, en
   lo nuevo. El azufre, en el medio y arriba. [C, L, O]
2. **Qué dibujo hace.** Hoja entera pareja (nitrógeno), entre las venas (magnesio abajo, hierro arriba), solo el borde
   (potasio), puntos sueltos (calcio), manchas grandes (fósforo), solo la punta (exceso de fertilizante).
3. **Si es parejo o al azar.** Lo que no es un bicho ni un hongo aparece parejo, en hojas de la misma edad y en varias plantas
   a la vez, y lo nuevo sale bien cuando se corrige. Las plagas y enfermedades aparecen salteadas, avanzan de a poco y dejan
   rastros: huevos, telita, pieles, excremento, polvo. [CO]
4. **Los datos mandan.** Los síntomas y los análisis de hoja no siempre coinciden [L]: hay que mirar pH, sales, riego y etapa
   junto con la foto. La misma hoja amarilla puede ser hambre, pH corrido o exceso de agua.
5. **El violeta solo no dice nada.** Puede ser genética, frío o estrés. En el ensayo de floración, la falta de fósforo puso
   violetas los pecíolos, no las hojas. [L, O]
6. **Las hojas dañadas no se recuperan.** Para saber si funcionó hay que mirar las nuevas.

## Cuándo se afirma algo

- **Una carencia, un exceso, o algo del riego, la luz o el pH, nunca por una foto.** La misma hoja amarilla tiene varios motivos:
  la app nombra dos o tres y dice qué mirar para saber cuál es.
- **Lo que se ve, sí:** un bicho, un hongo, las flores macho, una semilla. Cada uno de esos problemas dice en la base qué tiene
  que verse (`proof`), y la IA tiene que contar dónde lo ve.
- **«Sana» cumple lo mismo:** se tiene que ver la planta entera, o buena parte, y la IA no puede tener ningún «pero». Con una hoja
  suelta la app dice «no veo nada raro» y qué falta ver.
- **Un cogollo ya cortado no se revisa:** con una foto no se puede decir que no tenga moho, y si tiene no se fuma [GW2].
- **Con una foto que no es buena, nada:** borrosa, oscura o con luz violeta o amarilla no se afirma ni que está sana.
- **Un dato anotado que contradice baja la certeza**, salvo que el bicho o el hongo esté a la vista.

## Carencias

**Nitrógeno.** Empieza en las hojas viejas de abajo: verde pálido, después amarillo parejo toda la hoja, marrón y se cae. Va de
la punta hacia el centro [U, L] y sube por la planta. Pecíolos rojizos [L]. Es la que aparece más rápido. Ensayo en vegetativo:
30 mg/L deficiente, 80 con amarillo leve en hojas viejas, 160 lo mejor, 320 ya es demasiado [SB1].

**Fósforo.** Hojas viejas. En vegetativo: manchas verde oliva irregulares, hundidas y como mojadas, que se secan [C]. En
floración: puntitos amarillos que terminan en manchas secas grandes [L]. Antes, hojas oscuras con tinte bronce [O]. Típico de
tierra fría, empapada o arcillosa, o pH mayor a 7 [U]. Hasta 15 mg/L falta, 30 a 90 alcanza [SH]; dar más no rinde más [P1, P2].

**Potasio.** Hojas viejas: amarillo y después marrón en el borde, arrancando por los dientes, hacia adentro [C, O]. En
floración, también lesiones marrones junto a las venas chicas de las hojitas del cogollo [L]. Lo traban las sales altas y la
tierra fría [U]. Mucho potasio, a su vez, traba calcio, magnesio, zinc y hierro.

**Calcio.** En vegetativo se nota en lo nuevo: brotes chicos, folíolos angostos y pálidos en la base, puntas que mueren [C]. En
floración, en hojas grandes de abajo: puntos entre las venas con aro amarillo y centro marrón, cerca del borde, y puntas hacia
arriba; la hoja sigue verde [L, U]. Lo traban el exceso de agua, las sales, el amonio, el exceso de potasio o magnesio y las
raíces dañadas. Menos disponible con pH menor a 6,5 en tierra [O].

**Magnesio.** Hojas viejas y del medio: amarillo entre las venas, que quedan verdes y bien marcadas; después manchas marrones
[C, O]. En flora se ve desde la semana 4 [L]. Se ve recién cuando ya falta mucho: 2 mg/L; lo mejor es 20 a 35 mg/L [MG].

**Azufre.** Parecida a la de nitrógeno pero al revés: empieza arriba y en el medio. Amarillo desde la base de los folíolos [C],
primero en las hojitas de arriba [L]; tallos leñosos [O].

**Hierro.** Hojas nuevas: amarillo entre las venas desde la base del folíolo, con las de abajo sanas; en casos graves, casi
blancas [C]. Aparece con pH mayor a 7,5 [O], sustrato empapado o frío [U].

**Manganeso.** Red amarilla entre las venas en hojas de arriba y del medio, desde la vena central, con puntitos tostados [C]. En
floración no se vio [L]. Con pH alto.

**Boro.** Se deforman y mueren las puntas de crecimiento; hojas angostas, gruesas, quebradizas y retorcidas [C, O, U].

**Zinc.** Muy tardía. Hojas nuevas: borde amarillo desde los dientes y después tostado irregular [C]; bandas pálidas en la base y
hojas finas [O].

**Cobre.** Muy tardía. Hojas nuevas angostas y pálidas en la base, borde enroscado, flojas [C]; verde azulado y caídas [O].

**Molibdeno.** En nueve semanas sin molibdeno no se vio nada [C]. Muy rara: como falta de nitrógeno con hojas en forma de copa
[O].

## Excesos

**Nitrógeno.** Verde muy oscuro y brillante, puntas hacia abajo como garra, planta más chica, tallos flojos y más pulgones [U,
SB1]. En cáñamo, 300 ppm ya mostró quemado leve abajo y 450 a 600 ppm (2,85 mS/cm) secó hojas en toda la planta [AN]. En
floración es peor.

**Amonio.** Con todo el nitrógeno en forma de amonio: hojas enroscadas, bordes quemados en las puntas nuevas y muerte; con la
mitad murió el 40 % en floración; entre 10 y 30 % no hubo problemas [SB2].

**Fertilizante o sales.** Quemado solo en la punta de las hojas, en toda la planta; si sigue, todo el borde. Con sal (cloruro
de sodio) desde 5 mM ya hubo puntas quemadas en floración [YE].

**Manganeso y otros micronutrientes.** En hojas de abajo: borde amarillo que se seca y la hoja cae [C]. Casi siempre es pH
bajo (menor a 5 o 5,5) o un error de mezcla [NC].

**Boro.** Hojas de abajo con el borde amarillo y después marrón [C]. Raro: venenos para hormigas con ácido bórico [U].

**Magnesio.** Desde 70 mg/L, manchas secas en las hojas más viejas o puntas quemadas [MG2].

## pH y sales

- Tierra: 6,2 a 6,8. Coco y sustratos: 5,8 a 6,2. Hidro: 5,6 a 6,0 (los rangos que ya usa la app).
- Por debajo de 5,5 se traban N, P, K, S, Ca y Mg, y sobran hierro y manganeso. Por encima de 7 faltan hierro, manganeso, zinc,
  cobre y boro [LP]. Por debajo de 5,0 la planta deja de crecer [PS].
- El amarillo por falta de hierro apareció a pH 7,9 y no a 7,0 [NC].
- Subir pH de un sustrato: bicarbonato de potasio 2,4 g/L sube cerca de 0,8 puntos; no pasarse, lavar las hojas, y después
  regar con fertilizante completo porque no trae calcio ni magnesio [MSU].
- Hierro con pH alto: quelato EDDHA al suelo; el rociado foliar es un parche [U].
- Las sales se lavan regando de más con agua a buen pH y siguiendo con fertilizante suave y completo [U].

## Riego y raíz

**Exceso de agua.** Hojas caídas pero firmes y gordas, curvadas hacia abajo desde el pecíolo; peor después de regar; manchas
marrones en bordes y entre venas, amarillo general, algas, mosquitas, tierra siempre mojada [GW]. Se confunde con falta de
calcio o magnesio. Se arregla dejando secar, mejorando el drenaje y regando menos seguido, no menos cantidad.

**Falta de agua.** Hojas flojas y finas como papel, maceta liviana. El marchitado empieza con 20 a 30 % de la capacidad de la
maceta, de abajo hacia arriba. Una sequía fuerte amarillea las hojas grandes de abajo; una moderada no bajó la cosecha [CM].

**Raíz podrida (Pythium, Fusarium).** Raíces marrones y blandas en vez de claras y firmes, planta amarilla, chica y que se
marchita aunque haya agua; el tallo por dentro, marrón [PU1, PU2]. En hidro lo favorecen la solución tibia (20 a 30 °C) y el
poco oxígeno [VT].

**Mal de plántula.** El tallito se afina y marchita al ras de la tierra, y la plántula cae [PU2]. Mucha agua, poco aire.

**Mosquitas del sustrato.** Señal de que la superficie nunca se seca. Las larvas comen raíz fina: grave en plántulas. Dejar
secar la superficie, trampas amarillas, rodajas de papa para ver larvas, Bti o nematodos. Ciclo de unos 17 días a 24 °C [UC].

**Recién trasplantada.** Se cae uno o dos días después de mudarla, con la tierra bien de agua, y deja de crecer unos días. Se
le pasa sola en una semana con luz suave y agua alrededor de la raíz, sin fertilizar ni podar. Sol fuerte, viento y cambios
bruscos de temperatura la alargan [CT].

## Clima y luz

- De día 24 a 27 °C, de noche 20 a 24 °C. Más de 30 °C o menos de 20 °C frena la fotosíntesis. Humedad cerca de 60 % en
  vegetativo y 55 % o menos en flora. Lámpara a más de 30 cm de las puntas [LP].
- **Calor:** bordes hacia arriba («taco»), sobre todo cerca de la lámpara; cogollos con torrecitas [SE, GW].
- **Exceso de luz:** hojas de arriba pálidas o amarillas con venas verdes, solo donde pega la luz, difíciles de arrancar;
  cogollos blancos [GW]. Aclimatada, la planta tolera muchísima luz [LUZ1, LUZ2]. El exceso de UV enrosca y mancha desde el
  cuarto día, sin vuelta atrás [UV].
- **Falta de luz:** tallos largos y finos, mucho espacio entre nudos; el largo del entrenudo baja en línea con la luz [LUZ2].
- **Frío:** el violeta aparece entre 8 y 15 °C, solo en algunas genéticas [AF]. La tierra fría traba fósforo y potasio [U].

- **Manchas por rociarla:** aparecen uno o dos días después, solo en las hojas que se mojaron, y no avanzan. Las hace rociar
  con luz fuerte, la mezcla cargada, o aceite y azufre con pocos días de diferencia [PM].

## Bichos

| Bicho | Cómo se ve | Dato clave |
|---|---|---|
| Arañuela roja | Puntitos claros, bronceado, telita; abajo de la hoja | Calor y aire seco; una generación cada 5 a 15 días [LP]; el jabón y el aceite no matan huevos: hay que repetir [CS] |
| Ácaro bronceado | Bordes hacia arriba, gris apagado, quebradiza, polvillo dorado, sin telita | Invisible sin 15 a 20 aumentos [CS2, NC2] |
| Ácaro blanco | Lo nuevo sale retorcido, duro y brillante | Humedad alta; las hojas dañadas no se recuperan [U2] |
| Pulgón | Grupos en tallos y abajo de la hoja, pieles blancas, melaza | 1 a 4 mm; las hormigas lo delatan [PD] |
| Mosca blanca | Nubecita blanca al mover la planta | Lleva virus; trampas amarillas |
| Trips | Raspones plateados con puntitos negros | Pupa en la tierra: no reusar el sustrato [U3] |
| Minador | Caminitos claros dentro de la hoja | Sacar la hoja alcanza si son pocas |
| Orugas | Agujeros, bolitas oscuras, cogollo marrón por dentro | Bt con la oruga chica (menos de 1,2 cm); entran hongos por la herida [OR] |
| Cochinilla | Bolitas de algodón en nudos y tallos | Alcohol con hisopo; repetir cada semana porque salen de a tandas [UC2] |
| Hormiga cortadora | Medialunas prolijas en el borde, de un día para el otro | Barrera en el tallo o la maceta; ruda, lavanda, menta y ajo repelen [IN] |
| Caracoles y babosas | Agujeros irregulares y rastro de baba | Salen de noche |

Control suave [LP, IN]: aceite de neem (preventivo, nunca sobre flores), jabón potásico (10 a 20 g por litro según la guía de
INIA Chile), tierra de diatomeas en seco, Beauveria, purines de ortiga y cola de caballo.

## Hongos, bacterias y virus

**Oídio.** Polvo blanco que sale con el dedo. En hojas, tallos y cogollos. En un ensayo de invernadero, el bicarbonato de
potasio bajó 98 % la enfermedad; el azufre previene pero no cura, no se usa con más de 30 °C ni en floración [PM].

**Podredumbre del cogollo (Botrytis).** Una hojita del cogollo se seca de golpe; adentro está marrón y con pelusa gris. Con
humedad mayor a 70 % y 17 a 24 °C, cogollos densos [LP, U4]. No tiene cura: se corta de más y se baja la humedad a menos de 50 %
[U4]. **Lo que tiene moho no se consume**: Aspergillus y las toxinas de Fusarium son un riesgo serio, sobre todo con defensas
bajas, y no hay forma de sacarlas [GW2]. Fusarium también ataca el cogollo: pelusa blanca y rosada [PU3].

**Manchas de hoja** (Septoria, Bipolaris, Cercospora, Alternaria). Redondas, con anillos o borde más oscuro y halo amarillo,
desde las hojas de adentro y abajo, con fresco y mojado [U5]. Solo el laboratorio dice cuál es.

**Viroide (HLVd).** Muchas plantas no muestran nada. Entrenudos cortos, hojas chicas, crecimiento de costado, tallo
quebradizo, cogollos flojos y con poco olor; hasta la mitad de la cosecha [PU4]. Pasa por esquejes, tijeras y agua compartida.
Solo un análisis lo confirma, y en plantas chicas la raíz es más confiable que la hoja. Tijeras: lavandina al 10 o 20 %; el
alcohol no alcanza [OS].

**Virus.** Amarillo entre venas en hojas viejas parecido a falta de magnesio, que no mejora con magnesio; lo lleva la mosca
blanca [HA]. Mosaicos y hojas deformes.

## Cosas normales que asustan

- **Hojas viejas amarillas al final:** desde la semana 6 de flora las hojas más grandes y viejas amarillean de abajo hacia
  arriba aunque la planta esté perfecta [L].
- **Hojas mitad verdes y mitad amarillas (variegadas):** mutación, sin virus en las que se analizaron [PU5].
- **Violeta por genética:** en plantas sanas [PU6].
- **Cosecha:** la mayoría de los tricomas lechosos y algunos ámbar, tres cuartos de los pelos marrones [LP].

## Macho, hembra y semillas

- **Antes de florecer no hay forma de saberlo mirando.** Hojas, altura y forma son iguales: solo lo dice un análisis de ADN [OR2].
- **Dónde mirar:** en los nudos, donde la rama sale del tallo principal, sobre todo arriba y cerca de la luz [GW3].
- **Cuándo:** los machos muestran antes que las hembras [GW3, OR2]: unas 3 a 4 semanas desde que germinó, contra 4 a 8 [GW3].
- **Macho:** bolitas lisas que se juntan como un racimo, sin ningún pelito blanco. Al abrirse, cinco pétalos y polen [GW3, OR2].
- **Hembra:** una gotita más larga y finita, con uno o dos pelitos blancos. Los pelitos pueden tardar unos días, y hasta entonces
  se parece a una bolita: con una sola dudosa no alcanza. Las puntitas verdes al lado del nudo no son pelitos [GW3].
- **Cuántos salen machos:** de semilla común, entre un 30 y un 50 % [OR2].
- **Qué hacer con un macho:** cortarlo al ras y sacarlo en bolsa. Larga polen durante semanas [OR2].
- **Con semillas** la flor pone la fuerza ahí y pierde calidad [OR2, PU6]. Cuánto baja lo que tiene adentro todavía se discute [OR2].
- **Las semillas de una hermafrodita** dieron solo plantas hembra en el ensayo de Punja y Holmes [PU6]. La app dice que no conviene
  guardarlas porque pueden repetir el problema: eso es práctica de cultivo, no sale de ese ensayo.

## Qué mostró el examen

Se le pasaron a la IA fotos de internet con licencia libre, y se comparó con lo que se ve en cada una.

- **Primera vez, 15 fotos de problemas conocidos, con la versión del 24 de diciembre:** nombró primero lo correcto en 10. En lo
  que se ve (bichos, hongos, flores), 9 de 9. En lo que es color o aspecto general, 1 de 6. De ahí sale la regla de no afirmar.
- **Segunda vez, 28 fotos sin rótulo, con las reglas nuevas:** los 6 que no eran cannabis (un gato, una hamburguesa, un porro, un
  arce, un vitex y un tomate) los reconoció. Los 7 que dijo «macho» lo eran. No afirmó ninguna carencia.
- **Lo que falló esa segunda vez, ya corregido:** festejó «se ve sana» con luz violeta, no sabía decir «tiene semillas» y contó
  pelitos que en la foto no se ven.
- **Tercera vez, el 25 de diciembre, con la app publicada tal cual y una foto por consulta:** contestó 9, y las 9 como se esperaba
  (lo esperado se escribió antes). Seis no las había visto nunca. Un macho, una hembra y unas semillas los afirmó, y era así.
  Ante hojas amarillas, violetas o manchadas nombró dos o tres motivos, y con luz violeta pidió otra foto.
- **Lo que mostró esa tercera vez, ya corregido:** la app decía «¡Se ve sana!» aunque la IA aclarara que no era
  seguro (entre la segunda vez y esta, lo aclaró 12 de las 13 veces que lo dijo); a un cogollo ya cortado lo dio por sano y sin
  moho; se le escaparon tres palabras de manual, y una consulta se perdió porque el servidor no llegó a Google por un instante.
- **Cuarta vez, el mismo 25 de diciembre, con esas correcciones publicadas:** 4 fotos, las 4 como se esperaba. Un cogollo cortado:
  «ya está cosechado». Una hoja suelta: «no veo nada raro», y pidió la planta entera. Dos que nunca había visto: plantas enteras
  con luz blanca, «¡Se ve sana!», y un cogollo vivo de cerca, que no confundió con uno cortado y del que no afirmó nada.
- **Límite de la medida:** son pocas fotos. Las 28 de la segunda vez fueron de a 4 u 8 por consulta, con menos detalle que en la
  app y casi todas sin las láminas. Y ninguna mide lo que ayudan los registros del cultivo.

## Fuentes

Con letra corta para citarlas arriba. PMC = https://pmc.ncbi.nlm.nih.gov/articles/<id>

- **[C]** Cockson y otros, 2019. Applied Sciences 9:4432. https://doi.org/10.3390/app9204432
- **[L]** Llewellyn y otros, 2023. Plants 12:422. PMC9920212
- **[O]** OMAFRA (Ontario), guía de carencias en cáñamo, 2023. https://www.ontario.ca/files/2023-12/omafra-nutrient-deficiency-id-guide-for-hemp-en-2023-12-15_0.pdf
- **[U]** Utah State University, carencias en cáñamo. https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-nutrient-deficiencies
- **[U2]** Ácaro blanco. https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-broad-mite.php
- **[U3]** Trips. https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-thrips.php
- **[U4]** Podredumbre del cogollo. https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-bud-rot
- **[U5]** Manchas de hoja. https://extension.usu.edu/planthealth/ipm/notes_ag/hemp-leaf-spot
- **[LP]** Vaccarini y Pinto, «Cannabis y salud», Universidad Nacional de La Plata. https://sedici.unlp.edu.ar/bitstream/handle/10915/201751/Documento_completo.pdf?sequence=1
- **[IN]** INTA, control de plagas en la huerta y preparados caseros. https://www.argentina.gob.ar/sites/default/files/2023/08/inta_control_de_plagas_en_la_huerta.pdf · https://www.argentina.gob.ar/sites/default/files/2023/08/folletopreparadocasero.pdf · https://www.argentina.gob.ar/node/151402
- **[CO]** Cornell, abiótico o biótico. https://hemp.cals.cornell.edu/files/2024/01/Abiotic-vs-Biotic-Issues-96bce4e72ea62c20.pdf
- **[NC]** NC State, rangos en hoja de cáñamo. https://content.ces.ncsu.edu/hemp-leaf-tissue-nutrient-ranges
- **[NC2]** NC State, ácaro bronceado. https://content.ces.ncsu.edu/hemp-russet-mite-in-industrial-hemp
- **[CS]** Colorado State, arañuela. https://agsci.colostate.edu/agbio/ipm-pests/twospotted-spider-mite/
- **[CS2]** Colorado State, ácaro bronceado. https://agsci.colostate.edu/agbio/ipm-pests/29895-2/
- **[PD]** Purdue, plagas de cáñamo de interior. https://www.extension.entm.purdue.edu/publications/E-275/E-275.pdf
- **[OR]** Oregon State, oruga del cogollo. https://extension.oregonstate.edu/catalog/em-9626-corn-earworm-management-hemp
- **[OR2]** Oregon State, polen y sexo en cáñamo, EM 9279. https://extension.oregonstate.edu/catalog/pub/em9279
- **[GW3]** GrowWeedEasy, preflores (divulgación). https://www.growweedeasy.com/preflowers
- **[OS]** Oregon State, viroide. https://extension.oregonstate.edu/catalog/em-9570-hop-latent-viroid-hemp
- **[PM]** Pacific Northwest, oídio en cáñamo. https://pnwhandbooks.org/plantdisease/host-disease/hemp-cannabis-sativa-powdery-mildew · ensayo de la Universidad de Tennessee (W1132)
- **[UC]** Universidad de California, mosquitas del sustrato. https://ipm.ucanr.edu/home-and-landscape/fungus-gnats/
- **[UC2]** Universidad de California, cochinilla algodonosa. https://ipm.ucanr.edu/QT/mealybugscard.html
- **[CT]** Cornell, estrés por trasplante. https://cals.cornell.edu/school-integrative-plant-science/school-sections/horticulture-section/outreach-and-extension/pandemic-vegetable-gardening/pandemic-vegetable-gardening-2021-archive/avoid-transplant-shock
- **[VT]** Virginia Tech, Pythium en hidroponía. https://www.pubs.ext.vt.edu/SPES/spes-834-pythium-root-rot-in-hydroponic-lettuce-identification-prevention-and-management.html
- **[MSU]** Michigan State, corregir pH y sales del sustrato. https://www.canr.msu.edu/news/corrective_procedures_for_high_and_low_substrate_ph_and_ec
- **[SB1]** Saloner y Bernstein, 2020 (nitrógeno). PMC7704455 · **[SB2]** 2022 (amonio). PMC9198551
- **[AN]** Anderson y otros, 2021. PMC8320997 · **[SH]** Shiponi y Bernstein, 2021 (fósforo)
- **[P1]** PMC9724152 · **[P2]** PMC11882401 · **[MG]** Morad y Bernstein, 2023 · **[MG2]** PMC12739851
- **[YE]** Yep y otros, 2020 (sales). PMC7424260 · **[PS]** Plant and Soil, 2023. https://doi.org/10.1007/s11104-023-06341-8
- **[CM]** Crispim Massuela y otros, 2026 (sequía). PMC13581941
- **[LUZ1]** PMC8144505 · **[LUZ2]** PMC9551646 · **[UV]** PMC11685020 · **[AF]** Kim y otros, 2025 (frío y violeta). PMC12309197
- **[PU1]** Punja y otros, 2019. PMC6811654 · **[PU2]** 2024. PMC10974757 · **[PU3]** 2025. PMC12296103 · **[PU4]** 2023 (viroide). PMC10779078
- **[PU5]** 2023. PMC10779078 · **[PU6]** Punja y Holmes, 2020. PMC7329997 · Punja, 2021. PMC8451794
- **[HA]** Hadad y otros, 2019. PMC6784094 · **[GW2]** Gwinn y otros, 2023 (moho y toxinas). PMC10620813
- **[GW]** GrowWeedEasy (divulgación). https://www.growweedeasy.com · **[SE]** Sensi Seeds. https://sensiseeds.com/en/blog/cannabis-heat-stress-how-to-avoid-and-treat-it

## Lo que no se pudo confirmar

- No hay guías del INTA específicas para cannabis: las de huerta se usan como complemento.
- Las dosis de productos comerciales cambian según la marca: la app manda a leer la etiqueta.
- No hay fotos con licencia libre y confiables de exceso de riego, calor, luz quemando, falta de luz, frío y daño del ácaro
  blanco en cannabis: en la app esos llevan dibujo propio, y la IA se guía por la descripción.
- Cuánto acierta la IA solo se puede medir con la app publicada (la clave de Gemini no está en la PC).
