```python
import os, json
import pandas as pd

print("=== 1. fk_pendientes.csv & fks_2.csv ===")
for fn in ['fk_pendientes.csv', 'fks_2.csv']:
    if os.path.exists(fn):
        df = pd.read_csv(fn)
        print(f"\n--- {fn} (rows={len(df)}) ---")
        print("Columns:", list(df.columns))
        print(df.head(30).to_string())

print("\n=== 2. revision_hitos_oaipcs.xlsx ===")
if os.path.exists('revision_hitos_oaipcs.xlsx'):
    xls_h = pd.ExcelFile('revision_hitos_oaipcs.xlsx')
    print("Sheets:", xls_h.sheet_names)
    for sh in xls_h.sheet_names:
        df_h = pd.read_excel(xls_h, sh)
        print(f"Sheet {sh}: rows={len(df_h)}, cols={list(df_h.columns)}")
        print(df_h.head(20).to_string())

print("\n=== 3. BASE_CONFLICTOS_SOCIALES_2026.xlsx ===")
if os.path.exists('BASE_CONFLICTOS_SOCIALES_2026.xlsx'):
    xls_b = pd.ExcelFile('BASE_CONFLICTOS_SOCIALES_2026.xlsx')
    print("Sheets:", xls_b.sheet_names)
    for sh in xls_b.sheet_names:
        df_b = pd.read_excel(xls_b, sh)
        print(f"  {sh}: {len(df_b)} filas | cols: {list(df_b.columns)[:8]}")


```

```text
=== 1. fk_pendientes.csv & fks_2.csv ===

--- fk_pendientes.csv (rows=19) ---
Columns: ['table_schema', 'table_name', 'column_name', 'data_type', 'motivo']
   table_schema           table_name        column_name data_type                                                                                                                                       motivo
0          core        integraciones  entidad_origen_id      uuid                                                                                                                               sin precedente
1          core      caso_cronologia       anulacion_id      uuid                                                                                                                               sin precedente
2          core     cambio_normativo            fila_id  smallint                                                                                                                               sin precedente
3          core     output_contracts           query_id      uuid                                                                                                                               sin precedente
4          core               medios       anulacion_id      uuid                                                                                                                               sin precedente
5          core                casos       anulacion_id      uuid                                                                                                                               sin precedente
6          core           documentos       anulacion_id      uuid                                                                                                                               sin precedente
7          core     hitos_compromiso       anulacion_id      uuid                                                                                                                               sin precedente
8          core             demandas       anulacion_id      uuid                                                                                                                               sin precedente
9          core          compromisos       anulacion_id      uuid                                                                                                                               sin precedente
10         core    caso_nudo_critico       anulacion_id      uuid                                                                                                                               sin precedente
11         core           normativas       anulacion_id      uuid                                                                                                                               sin precedente
12         core     otros_documentos       anulacion_id      uuid                                                                                                                               sin precedente
13         core    alertas_tempranas       anulacion_id      uuid                                                                                                                               sin precedente
14         core  envios_comunicacion         entidad_id      uuid  POLYMORPHIC (entidad_tipo discrimina): 17 matches con casos. Validacion en aplicacion. No es FK simple. [RESUELTO: CHECK constraint creado]
15         core       notificaciones         entidad_id      uuid                POLYMORPHIC (entidad_tipo + tipo): tabla vacia. No verificable. Validacion en aplicacion. [RESUELTO: CHECK constraint creado]
16         core               medios         entidad_id      text                             POLYMORPHIC (entidad_tipo): uuid embebido en text. Validacion en aplicacion. [RESUELTO: CHECK constraint creado]
17         core              adjunto         entidad_id      uuid  POLYMORPHIC (entidad_tipo): 3 matches con alertas_tempranas. Validacion en aplicacion. No es FK simple. [RESUELTO: CHECK constraint creado]
18         core      tablero_tarjeta         entidad_id      uuid                       POLYMORPHIC (entidad_tipo): tabla vacia. No verificable. Validacion en aplicacion. [RESUELTO: CHECK constraint creado]

--- fks_2.csv (rows=480) ---
Columns: ['Unnamed: 0', 'tabla_origen_schema', 'tabla_origen', 'constraint_name', 'columnas_origen', 'tabla_destino_schema', 'tabla_destino', 'columnas_destino', 'on_delete', 'on_update', 'esta_validada']
    Unnamed: 0 tabla_origen_schema          tabla_origen                            constraint_name      columnas_origen tabla_destino_schema      tabla_destino columnas_destino  on_delete  on_update  esta_validada
0            0               agent          feedback_log             feedback_log_revisado_por_fkey         revisado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
1            1               agent       lessons_learned          lessons_learned_aprobado_por_fkey         aprobado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
2            2               agent              llm_call          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
3            3               agent       llm_call_202611          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
4            4               agent       llm_call_202612          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
5            5               agent       llm_call_202701          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
6            6               agent       llm_call_202702          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
7            7               agent       llm_call_202703          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
8            8               agent      llm_call_default          llm_call_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
9            9               agent                sesion            sesion_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
10          10               agent                sesion                     sesion_usuario_id_fkey           usuario_id                 core           usuarios               id  NO ACTION  NO ACTION           True
11          11               agent  synthetic_test_cases  synthetic_test_cases_caso_semilla_id_fkey      caso_semilla_id                 core              casos               id  NO ACTION  NO ACTION           True
12          12            analisis                  plan                     plan_aprobado_por_fkey         aprobado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
13          13            analisis                  plan                          plan_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
14          14            analisis                  plan                       plan_creado_por_fkey           creado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
15          15            analisis                  plan              plan_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
16          16               avisa            raw_ingest                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
17          17               avisa     raw_ingest_202611                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
18          18               avisa     raw_ingest_202612                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
19          19               avisa     raw_ingest_202701                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
20          20               avisa     raw_ingest_202702                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
21          21               avisa     raw_ingest_202703                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
22          22               avisa    raw_ingest_default                    raw_ingest_caso_id_fkey              caso_id                 core              casos               id  NO ACTION  NO ACTION           True
23          23                chat                  blob              blob_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
24          24                chat           cherry_pick              cherry_pick_aplicado_por_fkey         aplicado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
25          25                chat                commit            commit_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True
26          26                chat                  rama                       rama_creado_por_fkey           creado_por                 core           usuarios               id  NO ACTION  NO ACTION           True
27          27                chat                   ref                      ref_tag_autor_id_fkey         tag_autor_id                 core           usuarios               id  NO ACTION  NO ACTION           True
28          28                chat                reflog                       reflog_autor_id_fkey             autor_id                 core           usuarios               id  NO ACTION  NO ACTION           True
29          29                chat                remote            remote_nivel_clasificacion_fkey  nivel_clasificacion                 core  cat_clasificacion            nivel  NO ACTION  NO ACTION           True

=== 2. revision_hitos_oaipcs.xlsx ===
Sheets: ['Sheet1']
Sheet Sheet1: rows=45, cols=['codigo_caso', 'nombre_caso', 'codigo_compromiso', 'accion_compromiso', 'codigo_hito', 'descripcion_hito', 'estado_id', 'fecha_vencimiento', 'fecha_real', 'descripcion_evidencia', 'link_evidencia', 'motivo_revision']
     codigo_caso                                                                                         nombre_caso     codigo_compromiso                                                                                                                                                                                                                                                                                 accion_compromiso             codigo_hito                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              descripcion_hito  estado_id fecha_vencimiento fecha_real  descripcion_evidencia  link_evidencia          motivo_revision
0   CS-2012-0001               Reubicación de embarcaciones del Muelle 5E - Terminal Norte Multipropósito del Callao  CS-2012-0001_COMP001                                                                                                                                                                                          Participar activamente de las reuniones convocadas por PCM e informar sobre el desarrollo de las mismas.  CS-2012-0001_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      Participar activamente de las reuniones convocadas por PCM e informar sobre el desarrollo de las mismas.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
1   CS-2017-0001                       Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal de Supe  CS-2017-0001_COMP001                                                                                                                                                                                           Ejecutar la obra de mejoramiento del Desembarcadero Pesquero Artesanal (DPA) de Supe de Lima Provincias  CS-2017-0001_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             Aprobación del expediente técnico          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
2   CS-2017-0001                       Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal de Supe  CS-2017-0001_COMP001                                                                                                                                                                                           Ejecutar la obra de mejoramiento del Desembarcadero Pesquero Artesanal (DPA) de Supe de Lima Provincias  CS-2017-0001_C001_H002                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            Firma de contrato.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
3   CS-2017-0001                       Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal de Supe  CS-2017-0001_COMP001                                                                                                                                                                                           Ejecutar la obra de mejoramiento del Desembarcadero Pesquero Artesanal (DPA) de Supe de Lima Provincias  CS-2017-0001_C001_H003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               Inicio de ejecución de la obra.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
4   CS-2022-0002  Atención a pescadores artesanales afectados por el derrame de petróleo de la Refinería La Pampilla  CS-2022-0002_COMP002                                                                                                                                                                                                                        Promoción de crédito para mejorar embarcaciones o artes de pesca afectados  CS-2022-0002_C002_H001  "En el mes de enero de 2026, se alcanzó el hito de fortalecimiento de capacidades de 96 agentes de la pesca artesanal pertenecientes a las comunidades de Ancón y Ventanilla, mediante la ejecución de cursos técnico-productivos especializados. Dichas acciones formativas comprendieron los cursos “Buenas prácticas de liberación de tortugas marinas, aves y otras especies en captura incidental” y “Higiene, manipulación y preservación de recursos pesqueros”.\nEste hito constituye un punto de referencia en el avance del Plan de Reactivación Económica de la Zona Marino Costera 2026, al contribuir de manera directa al fortalecimiento de capacidades técnicas, de seguridad y de formalización de la pesca artesanal, orientadas a la mejora de prácticas sostenibles, la protección de los recursos hidrobiológicos y el cumplimiento de estándares sanitarios en la actividad pesquera."          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
5   CS-2024-0001                                 Rehabilitación del Desembarcadero Pesquero Artesanal de Los Órganos  CS-2024-0001_COMP001                                                                                                                                                                                                                                                                  Reapertura de DPA de los órganos  CS-2024-0001_C001_H003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      Saneamiento físico legal          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
6   CS-2024-0001                                 Rehabilitación del Desembarcadero Pesquero Artesanal de Los Órganos  CS-2024-0001_COMP001                                                                                                                                                                                                                                                                  Reapertura de DPA de los órganos  CS-2024-0001_C001_H004                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  Seguimiento de firma de Convenio sobre DPA de los Órganos por el GORE Piura.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
7   CS-2024-0002                Disputa por la administración de la Infraestructura Pesquera Artesanal de Chorrillos  CS-2024-0002_COMP001                                                                                                                                                                                                                                           Desocupar instalaciones del IPA por la OSPA José Olaya.  CS-2024-0002_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 Notificación oficial, evaluación de riesgos operativos y análisis de viabilidad del desalojo.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
8   CS-2024-0004                                         Uso de red de cortina de fondo en Cabo Blanco y Los Órganos  CS-2024-0004_COMP003                                                                                                                                                                                                  Conformación y acreditación de los COREVIPA (Comités de Vigilancia y Control Pesquero Artesanal)  CS-2024-0004_C003_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               Revisión de documentación presentada por Asociaciones Pesqueras          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
9   CS-2024-0004                                         Uso de red de cortina de fondo en Cabo Blanco y Los Órganos  CS-2024-0004_COMP004                                                                                                                                                                                          Aplicar medidas de corto plazo: fiscalización reforzada, registro obligatorio y control de desembarques.  CS-2024-0004_C004_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   Designación de inspectores.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
10  CS-2024-0004                                         Uso de red de cortina de fondo en Cabo Blanco y Los Órganos  CS-2024-0004_COMP004                                                                                                                                                                                          Aplicar medidas de corto plazo: fiscalización reforzada, registro obligatorio y control de desembarques.  CS-2024-0004_C004_H002                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           Implementación de operativos conjuntos (Capitanía, DIREPRO, Fiscalía) cada 15 días.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
11  CS-2024-0004                                         Uso de red de cortina de fondo en Cabo Blanco y Los Órganos  CS-2024-0004_COMP004                                                                                                                                                                                          Aplicar medidas de corto plazo: fiscalización reforzada, registro obligatorio y control de desembarques.  CS-2024-0004_C004_H003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         Establecimiento de puntos de desembarque autorizados.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
12  CS-2024-0004                                         Uso de red de cortina de fondo en Cabo Blanco y Los Órganos  CS-2024-0004_COMP005                                                                                                                                                                                                                   Atención a solicitud Gremio de Pescadores Artesanales “San Pedro” – Los Organos  CS-2024-0004_C005_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               Emisión de aclaraciones respecto a la realización de faenas de pesca fuera de las cinco millas marinas con arte de pesca red cortina de fondo, en el marco de la Resolución Ministerial N° 000115-2026-PRODUCE.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
13  CS-2025-0001                                Ocupación informal de terreno del Parque Industrial de Ancón (AAMEC)  CS-2025-0001_COMP002                                                                                                                                                                                               PNDP y OGA Produce, realizan acciones para salvaguardar predio destinado al Parque industrial Ancón  CS-2025-0001_C002_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 PNDP solicita a SBN confirmar la titularidad del predio colindante al Parque Industrial Ancón          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
14  CS-2025-0001                                Ocupación informal de terreno del Parque Industrial de Ancón (AAMEC)  CS-2025-0001_COMP002                                                                                                                                                                                               PNDP y OGA Produce, realizan acciones para salvaguardar predio destinado al Parque industrial Ancón  CS-2025-0001_C002_H002                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 OGA coordinará con PNDP para elaborar y colocar un cartel grande que informe a la población que el terreno es de propiedad pública, está destinado al PIA, ya fue adjudicado.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
15  CS-2025-0001                                Ocupación informal de terreno del Parque Industrial de Ancón (AAMEC)  CS-2025-0001_COMP002                                                                                                                                                                                               PNDP y OGA Produce, realizan acciones para salvaguardar predio destinado al Parque industrial Ancón  CS-2025-0001_C002_H003                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                DVMYPE oficiará a MINDEF solicitando adoptar medidas urgentes del predio bajo su admiistración          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
16  CS-2025-0006                   Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal de Chimbote  CS-2025-0006_COMP002                                                                                        DIREPRO Áncash debe ejecutar 04 IOARR para mejorar infraestructura del DPA: i) Emisor Submarino, ii) Cobertura en área de fileteo, iii) Defensa en el muelle y iv) cobertura en área de tratamiento previo  CS-2025-0006_C002_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              Elaboración y aprobación del expediente técnico de 01 IOARR: i) Emisor Submarino          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
17  CS-2025-0007                 Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal Faro Matarani  CS-2025-0007_COMP001  Ejecutar la obra de mejoramiento del DPA Faro Matarani\nResolución N°24-2024-FONDEPES/DIGENIPAA, Expediente Técnico de Saldo de Obra del proyecto: MEJORAMIENTO Y ADECUACIÓN A LA NORMA SANITARIA DE LA INFRAESTRUCTURA PESQUERA PARA CONSUMO HUMANO DIRECTO DE EL FARO MATARANI\nCUI: N°2172690  CS-2025-0007_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             Firma de contrato          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
18  CS-2025-0007                 Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal Faro Matarani  CS-2025-0007_COMP001  Ejecutar la obra de mejoramiento del DPA Faro Matarani\nResolución N°24-2024-FONDEPES/DIGENIPAA, Expediente Técnico de Saldo de Obra del proyecto: MEJORAMIENTO Y ADECUACIÓN A LA NORMA SANITARIA DE LA INFRAESTRUCTURA PESQUERA PARA CONSUMO HUMANO DIRECTO DE EL FARO MATARANI\nCUI: N°2172690  CS-2025-0007_C001_H002                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   Inicio de ejecución de la obra de mejoramiento del muelle pesquero, con acompañamiento técnico para asegurar la adecuación sanitaria de la infraestructura.          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL
19  CS-2025-0008                     Mejoramiento de infraestructura del Desembarcadero Pesquero Artesanal de Huacho  CS-2025-0008_COMP001                                                                                                                                                                                                                                            Conformación de mesa de trabajo para definir tarifario  CS-2025-0008_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     Enviar observaciones a OSPA administadora          4               NaT        NaT                    NaN             NaN  CUMPLIDO_SIN_FECHA_REAL

=== 3. BASE_CONFLICTOS_SOCIALES_2026.xlsx ===
Sheets: ['Respuestas de formulario 1', 'BRIDGE_Capacitacion_Participant', 'DIM_Capacitaciones', 'FACT_Analisis_Casos', 'BRIDGE_Alerta_Recurso', 'BRIDGE_Caso_ActorEstado', 'LOG_Accesos', 'FACT_Casos', 'FACT_Proceso_Caso', 'FACT_RED_RADAR', 'FACT_NODO', 'FACT_Proceso_Reporte', 'DIM_Paso_Proceso_Caso', 'DIM_Paso_Proceso', 'FACT_Historial_Estado', 'DIM_Tipo_Cambio', 'LOG_Envios', 'DIM_Alertas', 'DIM_Reporte_Rapido', 'DIM_ClimaSocial', 'DIM_ClimaSocial_Focalizado', 'DIM_Riesgos', 'DIM_Locales', 'DIM_Destinatarios_Fijos', 'DIM_Recurso_Pesca', 'DIM_Estado_Proceso', 'BRIDGE_Caso_Recurso', 'BRIDGE_Caso_Demandas', 'BRIDGE_Alerta_Demandas', 'BRIDGE_Alerta_ActorEstado', 'DIM_Tipo_Tematica', 'DIM_Demandas', 'DIM_anuncios_acuerdos', 'DIM_Nivel_Alertas', 'BRIDGE_Caso_Descencadenantes', 'BRIDGE_Caso_Impulsores', 'BRIDGE_Caso_Causas', 'BRIDGE_Caso_Medios', 'BRIDGE_ACTOR_GRUPO', 'BRIDGE_Caso_POSICIONES', 'BRIDGE_Caso_INTERESES', 'BRIDGE_Caso_NECESIDADES', 'BRIDGE_Caso_INETERES_COMUNES', 'DIM_Descencadenantes', 'DIM_Impulsores', 'DIM_Causas', 'DIM_Medios', 'DIM_Tipo_Proceso', 'DIM_Acciones_Hitos', 'DIM_Hitos', 'DIM_REDACCION', 'DIM_COORDINACION_TECNICA', 'DIM_MESAS_GRUPOS', 'DIM_ORGANIZACION', 'DIM_TIPO_ORG', 'DIM_Actores', 'DIM_Actores_Estado', 'FACT_Hechos_Casos', 'BRIDGE_Caso_Depto', 'BRIDGE_Caso_Actor', 'BRIDGE_RADAR_Actor', 'BRIDGE_Nodo_Actor', 'BRIDGE_Caso_Actor_Estado', 'BRIDGE_Alerta_Actor', 'BRIDGE_Reporte_Actor', 'BRIDGE_Reporte_Actor_Estado', 'BRIDGE_Clima_Actor', 'BRIDGE_Clima_Actor_Estado', 'BRIDGE_Sectorista_Departamento', 'DIM_Departamentos', 'DIM_Provincias', 'DIM_Distritos', 'DIM_Tipo_Caso', 'DIM_Rol_Actor', 'DIM_Tipo_Sector', 'DIM_Tipo_Actor', 'DIM_Tipo_Actor_Radar', 'DIM_Perfil', 'DIM_Intervencion', 'DIM_Sectoristas', 'DIM_Punto_Focal', 'DIM_Autoridades', 'DIM_Responsable', 'DIM_Entidad_Responsable', 'DIM_Area_Responsable', 'DIM_Unidades_Organicas_Responsa']
  Respuestas de formulario 1: 1 filas | cols: ['Marca temporal', 'Departamento', 'Provincia', 'Ambito_Geografico', 'ID_Caso_Vinculado', 'Titulo_Alerta', 'Situación_Actual', 'Hechos_Recientes']
  BRIDGE_Capacitacion_Participant: 9 filas | cols: ['ID_Relacion', 'ID_Capacitacion', 'ID_Actor_Estado', 'Inscrito', 'Culmino']
  DIM_Capacitaciones: 1 filas | cols: ['ID_Capacitacion', 'Tipo_Capacitacion', 'Titulo', 'Objetivo', 'Lugar', 'ID_Ubigeo', 'Modalidad', 'Fecha_Inicio']
  FACT_Analisis_Casos: 1 filas | cols: ['ID_Analisis', 'Codigo_Caso', 'Nombre_Caso', 'Resumen_Ejecutivo', 'ID_Departamento', 'ID_Riesgos', 'ID_Sector', 'ID_Tematica']
  BRIDGE_Alerta_Recurso: 32 filas | cols: ['ID_Relacion', 'ID_Recurso', 'ID_Alerta']
  BRIDGE_Caso_ActorEstado: 1 filas | cols: ['ID_Relacion', 'ID_Actor_Estado', 'ID_Caso']
  LOG_Accesos: 857 filas | cols: ['Fecha', 'DNI', 'Nombre', 'Rol', 'Resultado']
  FACT_Casos: 35 filas | cols: ['ID_Caso', 'ID_Tipo', 'Nombre_Caso', 'ID_Sector', 'ID_Tematica', 'Fecha_Inicio', 'ID_Ubigeo', 'ID_Provincia']
  FACT_Proceso_Caso: 36 filas | cols: ['ID_Proceso_Caso', 'ID_Caso', 'Paso_caso', 'ID_Responsable', 'Fecha_inicio', 'Fecha_Fin', 'Dias_Demora', 'Paso_caso.1']
  FACT_RED_RADAR: 1 filas | cols: ['ID_Radar', 'Nombre_RADAR', 'ID_Ubigeo', 'Nivel', 'Fecha_Instalación', 'Descripción']
  FACT_NODO: 1 filas | cols: ['ID_Nodo', 'ID_Radar', 'Nombre_Nodo', 'ID_Ubigeo', 'ID_Provincia', 'ID_Distrito', 'Nivel', 'Fecha_Instalación']
  FACT_Proceso_Reporte: 99 filas | cols: ['ID_Proceso', 'ID_Tipo_Reporte', 'Paso_Num', 'ID_Responsable', 'Fecha_Inicio', 'Fecha_Fin', 'Dias_Demora', 'Observaciones']
  DIM_Paso_Proceso_Caso: 4 filas | cols: ['Paso_caso', 'Nombre_caso', 'Estado_caso', 'Tipo_Responsable_caso', 'Dias_Plazo_Max', 'Descripción']
  DIM_Paso_Proceso: 3 filas | cols: ['Paso_Num', 'Nombre_Paso', 'Estado_Resultado', 'Tipo_Responsable', 'Dias_Plazo_Max']
  FACT_Historial_Estado: 33 filas | cols: ['ID_Historial', 'ID_Caso', 'Fecha_cambio', 'ID_Estado_Nuevo', 'ID_Riesgos', 'ID_Fase_Nueva', 'ID_Tipo_Cambio', 'Motivo_Cambio']
  DIM_Tipo_Cambio: 6 filas | cols: ['ID_Tipo_Cambio', 'Nombre', 'Descripción']
  LOG_Envios: 17 filas | cols: ['ID_Envio', 'Fecha_Envio', 'Canal', 'ID_Tipo_Reporte', 'ID_Documento', 'Paso_Num', 'ID_Remitente', 'Rol_Remitente']
  DIM_Alertas: 83 filas | cols: ['ID_Alerta', 'ID_Caso_Vinculado', 'Sectorista', 'Fecha', 'Fecha_Actualización', 'ID_Ubigeo', 'ID_Provincia', 'ID_Distrito']
  DIM_Reporte_Rapido: 1 filas | cols: ['ID_RR', 'ID_Caso_Vinculado', 'Sectorista', 'Fecha', 'Fecha_Actualización', 'ID_Ubigeo', 'ID_Provincia', 'ID_Distrito']
  DIM_ClimaSocial: 7 filas | cols: ['ID_Clima', 'ID_Caso_Vinculado', 'Sectorista', 'Fecha', 'Fecha_Actualización', 'ID_Ubigeo', 'ID_Provincia', 'ID_Distrito']
  DIM_ClimaSocial_Focalizado: 6 filas | cols: ['ID_Clima2', 'ID_Caso_Vinculado', 'Sectorista', 'Fecha', 'Fecha_Actualización', 'ID_Ubigeo', 'ID_Provincia', 'ID_Distrito']
  DIM_Riesgos: 3 filas | cols: ['ID_Riesgos', 'Tipo_Riesgo']
  DIM_Locales: 27 filas | cols: ['ID_Local', 'ID_Ubigeo', 'Nombre_Local', 'Dirección', 'Ubicación', 'Fotografia', 'Aforo', 'Ingresos']
  DIM_Destinatarios_Fijos: 4 filas | cols: ['ID_Destinatario', 'ID_AREA', 'Recibe_Alerta', 'Recibe_Clima', 'Recibe_RR', 'Canal_Preferido', 'Activo']
  DIM_Recurso_Pesca: 37 filas | cols: ['       ', 'Nombre_común_Recurso', 'Nombre_oficial_Recurso', 'Familia', 'Grupo biológico', 'Ámbito_Recurso']
  DIM_Estado_Proceso: 5 filas | cols: ['ID_Estado', 'Nombre_Proceso', 'Color_PBI', 'Es_Terminal']
  BRIDGE_Caso_Recurso: 0 filas | cols: ['ID_CR', 'ID_Recurso', 'ID_Caso']
  BRIDGE_Caso_Demandas: 12 filas | cols: ['ID_RELA_DEMANDA', 'ID_Caso', 'ID_Tematica', 'ID_DEMANDA', 'Descripcion_Demanda']
  BRIDGE_Alerta_Demandas: 231 filas | cols: ['ID_RELA_DEMANDA', 'ID_Tipo_Reporte', 'ID_ALERTA', 'ID_Tematica', 'ID_DEMANDA']
  BRIDGE_Alerta_ActorEstado: 5 filas | cols: ['ID_Relacion', 'ID_Alerta', 'ID_Actor_Estado']
  DIM_Tipo_Tematica: 7 filas | cols: ['ID_Tematica', 'Tipo_Tematica', 'Descripcion']
  DIM_Demandas: 325 filas | cols: ['ID_DEMANDA', 'Descripcion_Demanda', 'ID_ORGANIZACION', 'ID_CASO', 'ID_ALERTA', 'ID_TEMATICA', 'Fecha', 'Tipo_Evidencia_Registro']
  DIM_anuncios_acuerdos: 0 filas | cols: ['ID_acuerdos', 'acuerdo', 'Descripcion_acuerdos', 'ID_Area', 'ID_CASO', 'ID_RR', 'Fecha']
  DIM_Nivel_Alertas: 4 filas | cols: ['ID_NIVEL_ALERTA', 'Nivel', 'Descripción_Nivel ', 'Categoria']
  BRIDGE_Caso_Descencadenantes: 1 filas | cols: ['ID_RELA_ID_DESCENCADENANTES', 'ID_Analisis', 'ID_Caso', 'Descripcion_Descencadenantes']
  BRIDGE_Caso_Impulsores: 5 filas | cols: ['ID_RELA_ID_Impulsores', 'ID_Analisis', 'ID_Caso', 'Descripcion_Impulsores']
  BRIDGE_Caso_Causas: 4 filas | cols: ['ID_RELA_ID_Causas', 'ID_Analisis', 'ID_Caso', 'Descripcion_Causas']
  BRIDGE_Caso_Medios: 4 filas | cols: ['ID_RELA_ID_Medios', 'ID_Analisis', 'ID_Caso', 'Descripcion_Medios', 'Tipo_Medios', 'Link', 'Unnamed: 6']
  BRIDGE_ACTOR_GRUPO: 0 filas | cols: ['ID_RELA_ID_GRUPO_ACTOR', 'ID_Caso', 'ID_ORGANIZACIÓN']
  BRIDGE_Caso_POSICIONES: 0 filas | cols: ['ID_RELA_ID_POSICIONES', 'ID_Caso', 'ID_ORGANIZACIÓN', 'ID_POSICION', 'DESCRIPCION_POSICION']
  BRIDGE_Caso_INTERESES: 0 filas | cols: ['ID_RELA_ID_INTERESES', 'ID_Caso', 'ID_ORGANIZACIÓN', 'ID_INTERES', 'DESCRIPCION_INTERES']
  BRIDGE_Caso_NECESIDADES: 0 filas | cols: ['ID_RELA_ID_NECESIDADES', 'ID_Caso', 'ID_ORGANIZACIÓN', 'ID_NECESIDADES', 'DESCRIPCION_NECESIDADES']
  BRIDGE_Caso_INETERES_COMUNES: 0 filas | cols: ['ID_RELA_ID_INTERES_COMUNES', 'ID_Caso', 'ID_INTERES_COMUNES', 'DESCRIPCION_INTERES_COMUNES']
  DIM_Descencadenantes: 0 filas | cols: ['ID_DESCENCADENANTES', 'Descripción_Descencadenates']
  DIM_Impulsores: 0 filas | cols: ['ID_Impulsores', 'Descripción_Impulsores']
  DIM_Causas: 0 filas | cols: ['ID_Causas', 'Descripción_Causas']
  DIM_Medios: 0 filas | cols: ['ID_Medios', 'Nombre', 'Tipo_Medio', 'Enlace', 'Pincipal']
  DIM_Tipo_Proceso: 4 filas | cols: ['ID_Tipo_Reporte', 'Nombre_Tipo', 'Sigla', 'Prefijo_ID', 'Tiene_Flujo', 'Activo ']
  DIM_Acciones_Hitos: 8 filas | cols: ['ID_Accion', 'ID_Caso', 'N_Accion', 'Descripcion_Accion', 'ID_Area', 'ID_PF', 'ID_Hito', 'Tipo_evidencia']
  DIM_Hitos: 12 filas | cols: ['ID_Hitos', 'ID_Caso', 'N_Hito', 'Descripcion_Hito', 'Responsable_Hito', 'Validacion_Hito', 'Fecha_Planificada', 'Fecha_Real']
  DIM_REDACCION: 51 filas | cols: ['ID_Redaccion', 'ID_Caso', 'Fecha', 'Titulo_Redaccion', 'Tipo_Documento', 'Descripcion', 'Sectorista', 'Link_Archivo']
  DIM_COORDINACION_TECNICA: 4 filas | cols: ['ID_CT', 'ID_Caso', 'Fecha', 'Titulo_Redaccion', 'Tipo_Documento', 'Descripcion', 'Sectorista', 'Link_Archivo']
  DIM_MESAS_GRUPOS: 21 filas | cols: ['ID_MESA_GRUPO', 'TIPO_ESPACIO', 'CON_NORMA', 'LINEA_OAIPCS', 'TITULO_MESA', 'TIPO_INSTRUMENTO', 'BASE_LEGAL', 'FECHA_NORMA']
  DIM_ORGANIZACION: 224 filas | cols: ['ID_ORGANIZACION', 'NOMBRE_ORGANIZACIÓN', 'ID_Ubigeo', 'Dirección', 'Fecha_constitución', 'ID_TIPO_ORG', 'Inscripción_sunarp', 'Cod_Actor']
  DIM_TIPO_ORG: 4 filas | cols: ['ID_TIPO_ORG', 'NOMBRE_TIPO']
  DIM_Actores: 828 filas | cols: ['ID_Actor', 'Nombre_Actor', 'DNI', 'Telefono', 'Email', 'Cargo', 'Id_organizacion', 'Abreviatura']
  DIM_Actores_Estado: 108 filas | cols: ['ID_Actor_Estado', 'Nombre_Actor', 'DNI', 'Telefono', 'Email', 'Cargo', 'ID_Entidad', 'ID_Area']
  FACT_Hechos_Casos: 80 filas | cols: ['ID_Hecho', 'ID_Caso', 'Fecha', 'Tipo_Hecho', 'Hecho_Crítico', 'Descripcion', 'ID_Sectorista', 'Tipo_evidencia_hecho']
  BRIDGE_Caso_Depto: 87 filas | cols: ['ID_Relacion', 'ID_Caso', 'ID_Ubigeo', 'Departamento', 'Es_Principal', 'Unnamed: 5']
  BRIDGE_Caso_Actor: 80 filas | cols: ['ID_Relacion', 'ID_Actor', 'ID_Caso']
  BRIDGE_RADAR_Actor: 1 filas | cols: ['ID_Relacion', 'ID_Actor_Estado', 'ID_Radar', 'ID_Actor_Radar']
  BRIDGE_Nodo_Actor: 3 filas | cols: ['ID_Relacion', 'ID_Actor_Estado', 'ID_Nodo', 'ID_Actor_Radar']
  BRIDGE_Caso_Actor_Estado: 61 filas | cols: ['ID_Relacion', 'ID_Actor_Estado', 'ID_Caso']
  BRIDGE_Alerta_Actor: 162 filas | cols: ['ID_RAA', 'ID_Alerta', 'ID_Actor', 'Rol_en_Alerta', 'Es_Principal', 'ID_Relacion']
  BRIDGE_Reporte_Actor: 1 filas | cols: ['ID_RRA', 'ID_RR', 'ID_Actor', 'Rol_en_Alerta', 'Es_Principal']
  BRIDGE_Reporte_Actor_Estado: 1 filas | cols: ['ID_RRA', 'ID_RR', 'ID_Actor_Estado', 'Rol_en_Alerta', 'Es_Principal']
  BRIDGE_Clima_Actor: 1 filas | cols: ['ID_Clima', 'ID_RR', 'ID_Actor', 'Rol_en_Alerta', 'Es_Principal']
  BRIDGE_Clima_Actor_Estado: 1 filas | cols: ['ID_Clima', 'ID_RR', 'ID_Actor_Estado', 'Rol_en_Alerta', 'Es_Principal']
  BRIDGE_Sectorista_Departamento: 27 filas | cols: ['ID_RSC', 'ID_Sectorista', 'ID_Departamento']
  DIM_Departamentos: 27 filas | cols: ['ID_Ubigeo', 'Departamento', 'Codigo_Depto', 'Region_Natural', 'Alcance', 'Latitud', 'Longitud', 'Capital']
  DIM_Provincias: 70 filas | cols: ['ID_Provincia', 'Cod_INEI', 'Nombre_Provincia', 'ID_Ubigeo', 'Nombre_Departamento']
  DIM_Distritos: 698 filas | cols: ['ID_Distrito', 'Cod_INEI', 'Nombre_Distrito', 'ID_Provincia', 'Nombre_Provincia', 'ID_Ubigeo', 'Nombre_Departamento', 'Estado']
  DIM_Tipo_Caso: 4 filas | cols: ['ID_Tipo', 'Tipo_Caso', 'Descripcion']
  DIM_Rol_Actor: 4 filas | cols: ['ID_Rol', 'Tipo_Rol', 'Descripcion']
  DIM_Tipo_Sector: 3 filas | cols: ['ID_Sector', 'Tipo_Sector', 'ID_Area']
  DIM_Tipo_Actor: 3 filas | cols: ['ID_Tipo_Actor', 'Tipo_Actor']
  DIM_Tipo_Actor_Radar: 3 filas | cols: ['ID_Actor_Radar', 'Tipo_Actor']
  DIM_Perfil: 3 filas | cols: ['ID_perfil', 'Tipo_Perfil']
  DIM_Intervencion: 4 filas | cols: ['ID_Intervencion', 'Tipo_Intervencion']
  DIM_Sectoristas: 15 filas | cols: ['ID_Sectorista', 'Nombre_Sectorista', 'DNI', 'clave_Sectorista', 'N_Casos', 'Cargo', 'ID_Entidad', 'ID_Area']
  DIM_Punto_Focal: 17 filas | cols: ['ID_PF', 'Nombre_PF', 'DNI', 'clave_PF', 'Cargo', 'ID_Entidad', 'ID_Area', 'ID_Unidad']
  DIM_Autoridades: 2 filas | cols: ['ID_AUTORIDADES', 'Nombre_Autoridades', 'DNI', 'clave_Autoridades', 'Cargo', 'ID_Entidad', 'ID_Area', 'ID_Unidad']
  DIM_Responsable: 3 filas | cols: ['ID_Responsable', 'ID_Origen', 'Tipo_Responsable', 'Tabla_Origen']
  DIM_Entidad_Responsable: 23 filas | cols: ['ID_Entidad', 'Nombre_Entidad', 'Abreviatura', 'Nivel', 'Estado']
  DIM_Area_Responsable: 66 filas | cols: ['ID_Area', 'Nombre_Area', 'Abreviatura', 'Id_Entidad', 'Estado']
  DIM_Unidades_Organicas_Responsa: 27 filas | cols: ['ID_Unidad', 'Nombre_Unidad', 'Abreviatura', 'Id_Area', 'Id_Entidad', 'Estado']


```

```python
import pandas as pd

base = 'extracted_outputs'

print("=== A. nivel3_casos_campos_faltantes.csv (all 62) ===")
df_cs = pd.read_csv(f'{base}/nivel3_casos_campos_faltantes.csv')
print(df_cs[['codigo_caso', 'codigo_legado', 'fecha_inicio', 'nivel_conflicto_id', 'tematica_id', 'region_principal_id', 'estado_id']].to_string())

print("\n=== B. actores_homonimos_exactos.csv (all 63 groups) ===")
df_hom = pd.read_csv(f'{base}/actores_homonimos_exactos.csv')
for nat, grp in df_hom.groupby('naturaleza', dropna=False):
    print(f"Naturaleza={nat}: {len(grp)} filas, {grp['nombre_norm'].nunique()} grupos")
print(df_hom[['nombre_norm', 'codigo_legado', 'nombre_actual', 'naturaleza', 'cargo_actual', 'region_id']].to_string())

print("\n=== C. alertas_territorio_incompleto.csv (all 47) ===")
df_tubi = pd.read_csv(f'{base}/alertas_territorio_incompleto.csv')
print(df_tubi[['codigo_alerta', 'region_id', 'provincia_id', 'distrito_id', 'distritos_detectados_en_texto']].to_string())


```

```text
=== A. nivel3_casos_campos_faltantes.csv (all 62) ===
            codigo_caso        codigo_legado fecha_inicio  nivel_conflicto_id  tematica_id  region_principal_id  estado_id
0          CS-2025-0005  CS-PRODUCE-2026-024   2025-01-01                 NaN          1.0                 16.0          1
1          CS-2026-0004  CS-PRODUCE-2026-009          NaN                 2.0          5.0                 24.0          1
2          CS-2026-0005  CS-PRODUCE-2026-010          NaN                 2.0          5.0                 14.0          1
3          CS-2026-0011  CS-PRODUCE-2026-005          NaN                 2.0          6.0                 11.0          1
4          CS-2026-0016                  NaN          NaN                 2.0          1.0                  7.0          1
5          CS-2026-0017                  NaN          NaN                 1.0          1.0                 14.0          1
6          CS-2026-0018                  NaN          NaN                 1.0          3.0                  NaN          1
7          CS-2026-0024                  NaN          NaN                 NaN          NaN                  5.0          1
8          CS-2026-0025                  NaN          NaN                 NaN          NaN                 12.0          1
9     CS-MI-REG-2019-20    CS-MI-REG-2019-20   2019-01-01                 NaN          2.0                 15.0          4
10    CS-MI-REG-2019-21    CS-MI-REG-2019-21   2019-01-01                 NaN          3.0                 15.0          4
11    CS-MI-REG-2019-32    CS-MI-REG-2019-32   2025-12-31                 NaN          5.0                 15.0          4
12    CS-MI-REG-2020-22    CS-MI-REG-2020-22   2020-01-01                 NaN          4.0                 15.0          4
13    CS-MI-REG-2025-30    CS-MI-REG-2025-30   2024-12-31                 NaN          6.0                 14.0          4
14    CS-MI-REG-2026-33    CS-MI-REG-2026-33   2026-04-15                 NaN          5.0                  7.0          4
15    CS-PA-INF-2017-26    CS-PA-INF-2017-26   2017-01-01                 NaN          2.0                  4.0          4
16    CS-PA-INF-2020-03    CS-PA-INF-2020-03   2020-01-01                 NaN          3.0                  7.0          4
17    CS-PA-INF-2025-02    CS-PA-INF-2025-02   2025-03-17                 NaN          2.0                 20.0          4
18    CS-PA-INF-2025-05    CS-PA-INF-2025-05   2024-12-31                 NaN          5.0                 15.0          4
19    CS-PA-REG-2019-13    CS-PA-REG-2019-13   2019-01-01                 NaN          1.0                 14.0          4
20    CS-PA-REG-2019-17    CS-PA-REG-2019-17   2019-01-01                 NaN          5.0                  2.0          4
21    CS-PA-REG-2019-23    CS-PA-REG-2019-23   2019-01-01                 NaN          5.0                 11.0          4
22    CS-PA-REG-2019-24    CS-PA-REG-2019-24   2019-01-01                 NaN          6.0                  NaN          4
23    CS-PA-REG-2019-25    CS-PA-REG-2019-25   2019-01-01                 NaN          1.0                  NaN          4
24    CS-PA-REG-2020-06    CS-PA-REG-2020-06   2020-01-01                 NaN          6.0                  4.0          4
25    CS-PA-REG-2020-31    CS-PA-REG-2020-31   2020-01-01                 NaN          5.0                  7.0          4
26    CS-PA-REG-2021-11    CS-PA-REG-2021-11   2021-01-01                 NaN          5.0                 20.0          4
27    CS-PA-REG-2022-15    CS-PA-REG-2022-15   2022-01-01                 NaN          3.0                  NaN          4
28    CS-PA-REG-2024-16    CS-PA-REG-2024-16   2024-01-01                 NaN          4.0                  NaN          4
29    CS-PA-REG-2025-04    CS-PA-REG-2025-04   2024-12-31                 NaN          4.0                  7.0          4
30    CS-PA-REG-2025-10    CS-PA-REG-2025-10   2020-01-01                 NaN          4.0                 24.0          4
31    CS-PA-REG-2026-09    CS-PA-REG-2026-09   2025-12-31                 NaN          3.0                  7.0          4
32    CS-PA-SOC-2016-12    CS-PA-SOC-2016-12   2016-01-01                 NaN          6.0                 14.0          4
33    CS-PA-SOC-2019-27    CS-PA-SOC-2019-27   2019-01-01                 NaN          3.0                  4.0          4
34    CS-PA-SOC-2022-19    CS-PA-SOC-2022-19   2022-01-01                 NaN          1.0                 15.0          4
35    CS-PA-SOC-2023-14    CS-PA-SOC-2023-14   2023-01-01                 NaN          2.0                 14.0          4
36  CS-PRODUCE-2026-021                  NaN          NaN                 NaN          NaN                 25.0          1
37  CS-PRODUCE-2026-026                  NaN          NaN                 NaN          NaN                  NaN          1
38  CS-PRODUCE-2026-030                  NaN          NaN                 NaN          NaN                 14.0          1
39  CS-PRODUCE-2026-033                  NaN          NaN                 NaN          NaN                  NaN          1
40  CS-PRODUCE-2026-035                  NaN          NaN                 NaN          NaN                  2.0          1
41         MD-2026-0001           OAIPCS-001   2024-12-31                 NaN          5.0                  NaN          1
42         MD-2026-0002           OAIPCS-002          NaN                 NaN          5.0                  NaN          1
43         MD-2026-0003           OAIPCS-003          NaN                 NaN          5.0                  NaN          1
44         MD-2026-0004           OAIPCS-004          NaN                 NaN          5.0                  NaN          1
45         MD-2026-0005           OAIPCS-005   2022-04-16                 NaN          5.0                  NaN          1
46         MD-2026-0006           OAIPCS-006   2020-09-20                 NaN          5.0                 16.0          1
47         MD-2026-0007           OAIPCS-007   2022-05-24                 NaN          5.0                  1.0          1
48         MD-2026-0008           OAIPCS-008   2023-06-28                 NaN          5.0                 21.0          1
49         MD-2026-0009           OAIPCS-009   2021-11-12                 NaN          5.0                  3.0          1
50         MD-2026-0010           OAIPCS-010   2025-05-28                 NaN          5.0                 13.0          1
51         MD-2026-0011           OAIPCS-011   2025-10-02                 NaN          5.0                 18.0          1
52         MD-2026-0012           OAIPCS-012   2023-01-13                 NaN          2.0                  NaN          1
53         MD-2026-0013           OAIPCS-013   2023-03-23                 NaN          5.0                  NaN          1
54         MD-2026-0014           OAIPCS-014   2024-06-11                 NaN          5.0                 16.0          1
55         MD-2026-0015           OAIPCS-015   2025-09-12                 NaN          1.0                  NaN          1
56         MD-2026-0016           OAIPCS-016   2025-08-16                 NaN          2.0                 16.0          1
57         MD-2026-0017           OAIPCS-017   2021-12-29                 NaN          5.0                 13.0          1
58         MD-2026-0018           OAIPCS-018   2026-02-13                 NaN          2.0                 25.0          1
59         MD-2026-0019           OAIPCS-019   2013-06-11                 NaN          5.0                 11.0          1
60         MD-2026-0020           OAIPCS-020   2025-07-18                 NaN          5.0                 19.0          1
61         MD-2026-0021           OAIPCS-034          NaN                 NaN          1.0                  NaN          1

=== B. actores_homonimos_exactos.csv (all 63 groups) ===
Naturaleza=organizacion: 32 filas, 16 grupos
Naturaleza=persona: 97 filas, 47 grupos
                                                nombre_norm codigo_legado                                           nombre_actual    naturaleza           cargo_actual  region_id
0                                     absalon asencio acuna       ACT-654                                   Absalon Asencio Acuña       persona          Representante       15.0
1                                     absalon asencio acuna       ACT-653                                   Absalon Asencio Acuña       persona          Representante       15.0
2                                          aldo panta paiva       ACT-672                                        Aldo Panta Paiva       persona             Presidente       20.0
3                                          aldo panta paiva       ACT-731                                        Aldo Panta Paiva       persona             Presidente       20.0
4                                                ampa paita       ORG-043                                              AMPA PAITA  organizacion                    NaN       20.0
5                                                ampa paita       ORG-044                                              AMPA Paita  organizacion                    NaN       20.0
6                              angella ivonne guzman alejos   ACT-EST-064                            Angella Ivonne Guzmán Alejos       persona               Director        NaN
7                              angella ivonne guzman alejos   ACT-EST-086                            Angella Ivonne Guzmán Alejos       persona               Director        NaN
8                                 armadores de la industria           NaN                               Armadores de la Industria  organizacion          Fidel Periche        NaN
9                                 armadores de la industria           NaN                               Armadores de la Industria  organizacion                    NaN        NaN
10                                    carlos moulet cedillo   ACT-EST-068                                   Carlos Moulet Cedillo       persona       Director General        NaN
11                                    carlos moulet cedillo   ACT-EST-090                                   Carlos Moulet Cedillo       persona       Director General        NaN
12                                 cesar jose bernabe perez   ACT-EST-103                                César José Bernabé Pérez       persona   Presidente Ejecutivo        NaN
13                                 cesar jose bernabe perez   ACT-EST-076                                César José Bernabé Pérez       persona   Presidente Ejecutivo        NaN
14                          christian antonio flores magino   ACT-EST-080                         Christian Antonio Flores Magino       persona     Director Ejecutivo        NaN
15                          christian antonio flores magino   ACT-EST-107                         Christian Antonio Flores Magino       persona     Director Ejecutivo        NaN
16   cooperativa pesquera de armadores de altura parachique       ORG-159  Cooperativa Pesquera de Armadores de Altura Parachique  organizacion                    NaN       20.0
17   cooperativa pesquera de armadores de altura parachique       ORG-171  Cooperativa Pesquera de Armadores de Altura Parachique  organizacion                    NaN       20.0
18                                 daniel hermoza negreiros       ACT-649                                Daniel Hermoza Negreiros       persona               Director       15.0
19                                 daniel hermoza negreiros       ACT-648                                Daniel Hermoza Negreiros       persona               Director       15.0
20                                 edgar h.o. jimenez caipa           NaN                                Edgar H.O. Jimenez Caipa  organizacion                    NaN        NaN
21                                 edgar h.o. jimenez caipa           NaN                                Edgar H.O. Jimenez Caipa  organizacion             Presidente        4.0
22                                       edgar quispe remon   ACT-EST-108                                      Edgar Quispe Remon       persona     Director Ejecutivo        NaN
23                                       edgar quispe remon   ACT-EST-081                                      Edgar Quispe Remon       persona     Director Ejecutivo        NaN
24                                      edith bautista leon   ACT-EST-067                                     Edith Bautista Leon       persona        Jefe de Oficina        NaN
25                                      edith bautista leon   ACT-EST-089                                     Edith Bautista Leon       persona        Jefe de Oficina        NaN
26                       elizabeth cristing sucapuca osnayo       ACT-820                      Elizabeth Cristing Sucapuca Osnayo       persona                    NaN        NaN
27                       elizabeth cristing sucapuca osnayo       ACT-819                      Elizabeth Cristing Sucapuca Osnayo       persona                    NaN        NaN
28                           felix antonio ipanaque jimenez       ACT-742                          Felix antonio Ipanaque Jimenez       persona          Subsecretario       20.0
29                           felix antonio ipanaque jimenez       ACT-685                          Félix Antonio Ipanaque Jimenez       persona          Subsecretario       20.0
30                    felix fabian puente de la vega chumbe   ACT-EST-084                   Félix Fabián Puente de la Vega Chumbe       persona  Coordinador Ejecutivo        NaN
31                    felix fabian puente de la vega chumbe   ACT-EST-062                   Félix Fabián Puente de la Vega Chumbe       persona  Coordinador Ejecutivo        NaN
32                                    fernando alarcon diaz   ACT-EST-074                                   Fernando Alarcón Díaz       persona     Director Ejecutivo        NaN
33                                    fernando alarcon diaz   ACT-EST-002                                   Fernando Alarcón Díaz       persona     Secretario General        NaN
34                                    fernando alarcon diaz   ACT-EST-101                                   Fernando Alarcón Díaz       persona     Director Ejecutivo        NaN
35                             freddy orlando galan fiestas       ACT-667                            Freddy Orlando Galán Fiestas       persona           Fiscalizador       20.0
36                             freddy orlando galan fiestas       ACT-702                            Freddy Orlando Galán Fiestas       persona              Dirigente       20.0
37                                    gilmer marcelo flores   ACT-EST-008                                   Gilmer Marcelo Flores       persona        Jefe de Oficina        NaN
38                                    gilmer marcelo flores   ACT-EST-010                                   Gilmer Marcelo Flores       persona       Director General        NaN
39                                              gore callao           NaN                                             GORE Callao  organizacion                    NaN        NaN
40                                              gore callao           NaN                                             GORE Callao  organizacion                    NaN        NaN
41                                                 gore ica           NaN                                                GORE ICA  organizacion                    NaN        NaN
42                                                 gore ica           NaN                                                GORE ICA  organizacion                    NaN       11.0
43                     guillermo sheyneider alegre usquiamo           NaN                    Guillermo Sheyneider Alegre Usquiamo       persona         Vicepresidente       15.0
44                     guillermo sheyneider alegre usquiamo       ACT-645                    Guillermo Sheyneider Alegre Usquiamo       persona          Representante       15.0
45                            harriet jasmine gomez moncada   ACT-EST-070                           Harriet Jasmine Gómez Moncada       persona               Director        NaN
46                            harriet jasmine gomez moncada   ACT-EST-092                           Harriet Jasmine Gómez Moncada       persona               Director        NaN
47                               harry jhon hawkins mederos   ACT-EST-066                              Harry Jhon Hawkins Mederos       persona        Jefe de Oficina        NaN
48                               harry jhon hawkins mederos   ACT-EST-088                              Harry Jhon Hawkins Mederos       persona        Jefe de Oficina        NaN
49                                    heberton lopez davila   ACT-EST-085                                   Heberton López Dávila       persona               Director        NaN
50                                    heberton lopez davila   ACT-EST-063                                   Heberton López Dávila       persona               Director        NaN
51                              hector rolando flores panta       ACT-743                             Hector Rolando Flores Panta       persona             Secretario       20.0
52                              hector rolando flores panta       ACT-674                             Héctor Rolando Flores Panta       persona             Secretario       20.0
53                                    hugo castaneda torres   ACT-EST-024                                   Hugo Castañeda Torres       persona       Director General        NaN
54                                    hugo castaneda torres   ACT-EST-040                                   Hugo Castañeda Torres       persona       Director General        NaN
55                                          hugo vila gomez   ACT-EST-079                                         Hugo Vila Gómez       persona     Secretario Técnico        NaN
56                                          hugo vila gomez   ACT-EST-106                                         Hugo Vila Gómez       persona     Secretario Técnico        NaN
57                                  javier querevalu puscas       ACT-701                                 Javier Querevalú Puscas       persona             Presidente       20.0
58                                  javier querevalu puscas       ACT-534                                 Javier Querevalú Puscas       persona                    NaN       20.0
59                           jorge federico hurtado llayqui       ACT-802                          Jorge Federico Hurtado Llayqui       persona            Coordinador       18.0
60                           jorge federico hurtado llayqui           NaN                          Jorge Federico Hurtado Llayqui       persona            Coordinador       18.0
61                                      jorge galan fiestas       ACT-734                                     Jorge Galan Fiestas       persona       Socio / Asociado       20.0
62                                      jorge galan fiestas       ACT-697                                     Jorge Galán Fiestas       persona       Socio / Asociado       20.0
63                           jose ernesto montalva de falla   ACT-EST-075                          José Ernesto Montalva De Falla       persona        Jefe de Oficina        NaN
64                           jose ernesto montalva de falla   ACT-EST-102                          José Ernesto Montalva De Falla       persona        Jefe de Oficina        NaN
65                                   jose luis alvarez saba       ACT-641                                  Jose Luis Alvarez Saba       persona             Secretario       20.0
66                                   jose luis alvarez saba       ACT-578                                  José Luis Álvarez Saba       persona             Secretario       20.0
67                                   jose luis alvarez saba       ACT-642                                  Jose Luis Alvarez Saba       persona             Secretario       20.0
68                            jose remigio collazos fiestas       ACT-700                           José Remigio Collazos Fiestas       persona              Dirigente       20.0
69                            jose remigio collazos fiestas       ACT-736                           Jose remigio Collazos Fiestas       persona       Socio / Asociado       20.0
70                                 jose sixto panta ramirez       ACT-737                                José Sixto Panta Ramírez       persona             Presidente       20.0
71                                 jose sixto panta ramirez       ACT-682                                José Sixto Panta Ramírez       persona             Presidente       20.0
72                                  juan felix vite fiestas       ACT-756                                 Juan Felix Vite Fiestas       persona         Vicepresidente       20.0
73                                  juan felix vite fiestas       ACT-529                                 Juan Felix Vite Fiestas       persona              Dirigente       20.0
74                                     juan salcedo fiestas       ACT-103                                    Juan Salcedo Fiestas       persona                    NaN        NaN
75                                     juan salcedo fiestas       ACT-145                                    Juan Salcedo Fiestas       persona               Pescador        NaN
76                         lourdes del pilar alvarez chavez   ACT-EST-069                        Lourdes del Pilar Álvarez Chávez       persona       Director General        NaN
77                         lourdes del pilar alvarez chavez   ACT-EST-091                        Lourdes del Pilar Álvarez Chávez       persona       Director General        NaN
78                                                luis diaz       ACT-010                                               Luis Díaz       persona             Presidente       11.0
79                                                luis diaz       ACT-715                                               Luis Díaz       persona             Presidente       15.0
80                           manuel ramos martinez carrasco       ACT-729                          Manuel Ramos martinez Carrasco       persona             Presidente       20.0
81                           manuel ramos martinez carrasco       ACT-671                          Manuel Ramos Martínez Carrasco       persona             Presidente       20.0
82                                      marybel vidal matos   ACT-EST-105                                     Marybel Vidal Matos       persona     Director Ejecutivo        NaN
83                                      marybel vidal matos   ACT-EST-078                                     Marybel Vidal Matos       persona     Director Ejecutivo        NaN
84                                    miguel velasquez pari       ACT-789                                   Miguel Velasquez Pari       persona                    NaN        NaN
85                                    miguel velasquez pari       ACT-600                                   Miguel Velasquez Pari       persona            Coordinador       11.0
86                          monica patricia saavedra chumbe   ACT-EST-072                         Mónica Patricia Saavedra Chumbe       persona   Presidente Ejecutivo        NaN
87                          monica patricia saavedra chumbe   ACT-EST-099                         Mónica Patricia Saavedra Chumbe       persona   Presidente Ejecutivo        NaN
88                                     nestor sipion bernal       ACT-524                                    Néstor Sipion Bernal       persona             Presidente        NaN
89                                     nestor sipion bernal       ACT-517                                    Néstor Sipion Bernal       persona            Coordinador        NaN
90                                     nestor sipion bernal       ACT-521                                    Néstor Sipion Bernal       persona            Coordinador        NaN
91                                      ospa de los organos           NaN                                     OSPA de los Organos  organizacion                    NaN       20.0
92                                      ospa de los organos           NaN                                     OSPA de los Organos  organizacion                    NaN        NaN
93                                         ospas de la zona           NaN                                        OSPAS de la zona  organizacion                    NaN        NaN
94                                         ospas de la zona           NaN                                        OSPAS de la zona  organizacion                    NaN        NaN
95                                         ospas de marcona           NaN                                        OSPAS DE MARCONA  organizacion                    NaN       11.0
96                                         ospas de marcona           NaN                                        OSPAS DE MARCONA  organizacion                    NaN        NaN
97                                   ospas de paita y piura           NaN                                  OSPAS de Paita y Piura  organizacion                    NaN        2.0
98                                   ospas de paita y piura           NaN                                  OSPAS de Paita y Piura  organizacion                    NaN        NaN
99                                        ospas de san jose           NaN                                       OSPAS de San José  organizacion                    NaN       14.0
100                                       ospas de san jose           NaN                                       OSPAS de San José  organizacion                    NaN        NaN
101                                        ospas del callao           NaN                                        OSPAS DEL CALLAO  organizacion                    NaN        7.0
102                                        ospas del callao           NaN                                        OSPAS DEL CALLAO  organizacion                    NaN        NaN
103                              ospas del litoral nacional           NaN                              OSPAS del litoral nacional  organizacion                    NaN        NaN
104                              ospas del litoral nacional           NaN                              OSPAS del litoral nacional  organizacion                    NaN        NaN
105                           patricia lacey morales franco   ACT-EST-087                           Patricia Lacey Morales Franco       persona               Director        NaN
106                           patricia lacey morales franco   ACT-EST-065                           Patricia Lacey Morales Franco       persona               Director        NaN
107                               pescadores del dpa huacho           NaN                               Pescadores del DPA Huacho  organizacion                    NaN       15.0
108                               pescadores del dpa huacho           NaN                               Pescadores del DPA Huacho  organizacion                    NaN        NaN
109                      pobladores del distrito de mi peru           NaN                      Pobladores del distrito de Mi Perú  organizacion                    NaN        7.0
110                      pobladores del distrito de mi peru           NaN                      Pobladores del distrito de Mi Perú  organizacion                    NaN        NaN
111                             rafael pastor paredes solis       ACT-015                             Rafael Pastor Paredes Solís       persona             Presidente        7.0
112                             rafael pastor paredes solis           NaN                             Rafael Pastor Paredes Solís       persona             Presidente        NaN
113                                 renato guevara carrasco   ACT-EST-100                                 Renato Guevara Carrasco       persona   Presidente Ejecutivo        NaN
114                                 renato guevara carrasco   ACT-EST-073                                 Renato Guevara Carrasco       persona   Presidente Ejecutivo        NaN
115                            renzo jose figueroa palomino   ACT-EST-071                            Renzo José Figueroa Palomino       persona               Director        NaN
116                            renzo jose figueroa palomino   ACT-EST-093                            Renzo José Figueroa Palomino       persona               Director        NaN
117                          ricardo gabriel herbozo colque   ACT-EST-052                          Ricardo Gabriel Herbozo Colque       persona       Director General        NaN
118                          ricardo gabriel herbozo colque   ACT-EST-007                          Ricardo Gabriel Herbozo Colque       persona             Presidente        NaN
119                                  sergio rodriguez soria   ACT-EST-104                                  Sergio Rodriguez Soria       persona     Director Ejecutivo        NaN
120                                  sergio rodriguez soria   ACT-EST-077                                  Sergio Rodriguez Soria       persona     Director Ejecutivo        NaN
121           sociedad nacional de pesca artesanal del peru       ORG-216           Sociedad Nacional de Pesca Artesanal del Perú  organizacion                    NaN       20.0
122           sociedad nacional de pesca artesanal del peru       ORG-205           Sociedad Nacional de Pesca Artesanal del Perú  organizacion                    NaN       20.0
123                                   valeria mezarina avia       ACT-630                                   Valeria Mezarina Avia       persona          Representante       15.0
124                                   valeria mezarina avia       ACT-631                                   Valeria Mezarina Avia       persona          Representante       15.0
125                                 veronica alberca estela       ACT-655                                 Veronica Alberca Estela       persona          Representante       15.0
126                                 veronica alberca estela       ACT-656                                 Veronica Alberca Estela       persona          Representante       15.0
127                               walter sipion huamanchumo       ACT-622                               Walter Sipion Huamanchumo       persona              Directivo       20.0
128                               walter sipion huamanchumo       ACT-628                               Walter Sipión Huamanchumo       persona             Presidente       14.0

=== C. alertas_territorio_incompleto.csv (all 47) ===
   codigo_alerta  region_id  provincia_id  distrito_id                                     distritos_detectados_en_texto
0     AT-2026-93        NaN           NaN          NaN                                                               NaN
1     AT-2026-79       20.0           NaN          NaN                          Lambayeque, Marco, Paita, Piura, Sechura
2     AT-2026-81       18.0          49.0          NaN                                         Arequipa, Moquegua, Tacna
3     AT-2026-82       20.0           NaN          NaN                                             Marco, Piura, Sechura
4     AT-2026-83       20.0           NaN          NaN                             Callao, Paita, Piura, Sechura, Tumbes
5     AT-2026-67       11.0           NaN          NaN                                                               NaN
6     AT-2026-68       15.0           NaN          NaN  Ancón, Aucallama, Chancay, Huacho, Santa, Santa Rosa, Ventanilla
7     AT-2026-69       15.0           NaN          NaN                                                        Ventanilla
8     AT-2026-54       15.0           NaN          NaN                                                             Tacna
9     AT-2026-59       15.0           NaN          NaN          Ancón, Aucallama, Chancay, Santa, Santa Rosa, Ventanilla
10    AT-2026-78       20.0           NaN          NaN                            Lambayeque, Santa, Santa Rosa, Sechura
11    AT-2026-61       20.0           NaN          NaN                                       Lambayeque, Piura, San José
12    AT-2026-62        4.0           NaN          NaN             Arequipa, La Perla, Lomas, Marcona, Morales, San Juan
13    AT-2026-65       20.0           NaN          NaN                                                           Sechura
14    AT-2026-66       11.0           NaN          NaN                                          Marco, Pisco, San Andrés
15    AT-2026-50        7.0           NaN          NaN                                                     Callao, Marco
16    AT-2026-70       11.0           NaN          NaN                                                           Marcona
17    AT-2026-13        NaN           NaN          NaN                                                               NaN
18    AT-2026-63        4.0           NaN          NaN                                         Arequipa, Moquegua, Tacna
19    AT-2026-45        NaN           NaN          NaN                                                             Islay
20    AT-2026-44        NaN           NaN          NaN                 Callao, Casma, Chimbote, Paita, Pucusana, Sechura
21    AT-2026-17       20.0           NaN          NaN                                                               NaN
22    AT-2026-41        2.0           NaN          NaN                                                          Chimbote
23    AT-2026-04       23.0           NaN          NaN                                                             Tacna
24    AT-2026-71       18.0          49.0          NaN                                                          Moquegua
25    AT-2026-23        2.0           8.0          NaN                         Chimbote, Coishco, Jesús, Pimentel, Santa
26    AT-2026-43       15.0           NaN        425.0                                                             Ancón
27    AT-2026-18       12.0           NaN          NaN                    Huancayo, Junín, Marco, Pariahuanca, Yuracyacu
28    AT-2026-40       12.0           NaN        362.0                   Cuenca, Huancayo, Junín, Pariahuanca, Yuracyacu
29    AT-2026-37       12.0           NaN        362.0                           Huancayo, Junín, Pariahuanca, Yuracyacu
30    AT-2026-46        2.0           NaN          NaN                                                 Samanco, Santiago
31    AT-2026-72       15.0           NaN          NaN                                                        Ventanilla
32    AT-2026-74        NaN           NaN          NaN                           Arequipa, Moquegua, Paita, Piura, Tacna
33    AT-2026-73       20.0           NaN          NaN                                        Lambayeque, Piura, Sechura
34    AT-2026-53       20.0           NaN          NaN                                                   Callao, Máncora
35    AT-2026-55       11.0           NaN          NaN            Arequipa, Mollendo, Moquegua, Pisco, San Andrés, Tacna
36    AT-2026-80       24.0           NaN          NaN                                              Paita, Piura, Tumbes
37    AT-2026-56       15.0           NaN          NaN          Ancón, Aucallama, Chancay, Santa, Santa Rosa, Ventanilla
38    AT-2026-60       20.0           NaN          NaN                                               Marco, Paita, Piura
39    AT-2026-10       11.0           NaN          NaN                                          Marco, Marcona, San Juan
40    AT-2026-98       14.0           NaN          NaN                                     Lambayeque, Santa, Santa Rosa
41    AT-2026-75       23.0           NaN          NaN                                                               NaN
42    AT-2026-58       15.0           NaN          NaN                                                    Gamarra, Marco
43    AT-2026-01       20.0           NaN          NaN                                                               NaN
44    AT-2026-77       11.0           NaN          NaN                       Arequipa, Lomas, Marcona, Pisco, San Andrés
45    AT-2026-14       15.0           NaN          NaN                                                             Ancón
46    AT-2026-26       11.0           NaN          NaN                                                 Pisco, San Andrés


```

```python
import pandas as pd

df_h = pd.read_excel('revision_hitos_oaipcs.xlsx')
print("=== Special rows in revision_hitos_oaipcs.xlsx ===")
print(df_h[df_h['motivo_revision'] != 'CUMPLIDO_SIN_FECHA_REAL'][['codigo_caso', 'codigo_compromiso', 'codigo_hito', 'descripcion_hito', 'estado_id', 'fecha_vencimiento', 'fecha_real', 'motivo_revision']].to_string())

df_fks = pd.read_csv('extracted_outputs/fks_actuales_neon.csv')
print("\n=== fks_actuales_neon.csv ===")
print("Rows:", len(df_fks), "| Cols:", list(df_fks.columns))
print(df_fks.head(10).to_string())


```

```text
=== Special rows in revision_hitos_oaipcs.xlsx ===
     codigo_caso     codigo_compromiso             codigo_hito                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             descripcion_hito  estado_id fecha_vencimiento fecha_real                  motivo_revision
41  CS-2025-0002  CS-2025-0002_COMP001  CS-2025-0002_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 Gestión y obtención de financiamiento para la ejecución del proyecto.\n(Solicitud de demanda de recursos adicionales al MEF y aprobación para la inclusión del proyecto en el APM 2027-2028)          1        2026-06-01 2026-06-01  ESTADO_PENDIENTE_CON_FECHA_REAL
42  CS-2024-0003  CS-2024-0003_COMP001  CS-2024-0003_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       Hito 1          1               NaT        NaT        PLACEHOLDER_HITO_GENERICO
43  CS-2026-0018  CS-2026-0018_COMP001  CS-2026-0018_C001_H001                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       Hito 1          1               NaT        NaT        PLACEHOLDER_HITO_GENERICO
44  CS-2025-0004  CS-2025-0004_COMP002  CS-2025-0004_C002_H001  1. Mediante Carta Múltiple N.º 006-2025-PRODUCE/DGA del 10.12.2025, la DGA cursó la invitación a los representantes del Gremio de Buzos de la Bahía de Sechura y del Gremio de Extractores de Mariscos Parachique La Bocana, con la finalidad de sostener una reunión el día 11.12.2025. Cabe precisar que los representantes de los gremios manifestaron que no participarían en dicha reunión sin la presencia del Ministro de la Producción.\n2. Al respecto, mediante Carta N.º 001-2025-PRODUCE/DGA del 07.01.2026, se cursó nuevamente la invitación al Gremio de Extractores de Mariscos Parachique La Bocana, informándose que la reunión contaría con la participación del Viceministro de Pesca y Acuicultura, así como de representantes de SANIPES, IMARPE, DGPA y la DIREPRO Piura, programándose para el día 16.01.2026. No obstante, los representantes del referido gremio tampoco asistieron a dicha reunión.\n3. Cabe precisar que el día 16.01.2026, tres (03) representantes del citado gremio sostuvieron una reunión con la DGA, en la cual se estableció conexión con SANIPES a fin de absolver consultas relacionadas con el desarrollo de actividades acuícolas en zonas de amortiguamiento. Al respecto, se indicó que la Resolución Ministerial N.º 124-2020-PRODUCE, que aprueba las medidas de ordenamiento para el desarrollo de la acuicultura en la Bahía de Sechura, establece en su artículo 3, referido al acceso a la acuicultura, que las áreas definidas como corredores de navegación, zonas de amortiguamiento y áreas tradicionales de pesca no pueden ser utilizadas para el desarrollo de actividades acuícolas.          6               NaT        NaT          TEXTO_NARRATIVO_EXTENSO

=== fks_actuales_neon.csv ===
Rows: 505 | Cols: ['schema_origen', 'tabla_origen', 'constraint_name', 'columnas_origen', 'schema_destino', 'tabla_destino', 'on_delete', 'validada']
  schema_origen      tabla_origen                    constraint_name      columnas_origen schema_destino      tabla_destino  on_delete  validada
0         agent      feedback_log     feedback_log_revisado_por_fkey         revisado_por           core           usuarios  NO ACTION      True
1         agent   lessons_learned  lessons_learned_aprobado_por_fkey         aprobado_por           core           usuarios  NO ACTION      True
2         agent          llm_call  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
3         agent   llm_call_202611  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
4         agent   llm_call_202612  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
5         agent   llm_call_202701  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
6         agent   llm_call_202702  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
7         agent   llm_call_202703  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
8         agent  llm_call_default  llm_call_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True
9         agent            sesion    sesion_nivel_clasificacion_fkey  nivel_clasificacion           core  cat_clasificacion  NO ACTION      True


```

# Plan Maestro de Cierre AVISA-PRODUCE (Niveles 2, 3 y 4): Taxonomía por Complejidad, Automatización LLM e Instrucciones de Ejecución

El diagnóstico integral ejecutado el 2026-12-07 sobre la instancia Neon de PostgreSQL (`core`, `territorio`, `analytics`, `audit`, `gis`, `ref`, `config`, `agent`, `chat`, `analisis`, `avisa`) y el libro maestro `BASE_CONFLICTOS_SOCIALES_2026.xlsx` (86 hojas) confirma una base relacional con **505 llaves foráneas activas** (25 con prefijo explícito `fk_*`), **5 restricciones `CHECK` polimórficas** operativas y **5 tablas de auditoría**. Para llevar la plataforma a cierre de producción sin romper vistas dependientes ni introducir regresiones de integridad, los **26 frentes de cambio** se ordenan en **5 fases de complejidad creciente**, situando en el centro (Fase III) las tareas textuales y de resolución de entidades candidatas a automatización con LLM.

---

## Mapa General de Ejecución por Gradiente de Complejidad

| Fase | Nivel de Complejidad | Mecanismo Principal | Ítems del Plan | Volumen de Registros Afectados | Prerrequisito Bloqueante |
| --- | --- | --- | --- | --- | --- |
| **Fase I** | **Baja** (Determinista) | SQL `UPDATE` / `DELETE` directo por clave exacta | Ítems 1 al 8 | 2 casos prueba + 5 códigos legado + 3 casos diferidos + 23 actores región + 92 demandas | Respaldo lógico (`pg_dump`) previo al lote |
| **Fase II** | **Media-Baja** (Relacional y DDL) | SQL de enlace puente + `ALTER TABLE` | Ítems 9 al 12 | 4 alertas `-bis` + 30 filas puente diferidas + 5 `CHECK` + FKs pendientes | Fase I completada (códigos y casos limpios) |
| **Fase III** | **Media** (Textual y Semántica) | **Pipeline LLM (Producer-Critic + JSON Schema)** + embeddings | Ítems 13 al 18 | 7 alertas JSON + 47 alertas ubigeo + 63 grupos homónimos + 62 casos + 343 orgs + 155 vínculos | Fase II completada (evita duplicar vínculos antes de fusionar) |
| **Fase IV** | **Media-Alta** (Funcional / Negocio) | Curaduría institucional OAIPCS (*Human-in-the-Loop*) | Ítems 19 al 21 | 45 hitos observados + 56 compromisos + 118 hitos sin responsable + 21 mesas | Entrega de matrices pre-llenadas desde Fase III  |
| **Fase V** | **Alta** (Arquitectura y Seguridad) | DDL transaccional, Triggers de cascada y Cifrado PII | Ítems 22 al 26 | Tabla `core.anulaciones` + 7 alertas en caso anulado + 166 contactos planos + 803 filas PII | Fases I–IV cerradas y auditoría de lectura en vistas |

---

## Fase I — Complejidad Baja: Limpieza Determinista, Saneamiento de Prueba e Invariantes Básicas

Esta fase agrupa intervenciones de riesgo mínimo donde la regla de transformación es unívoca (igualdad exacta de claves o predicados booleanos) y no requiere interpretación semántica ni validación de campo.

### 1. Depuración de registros ficticios de prueba activos en `core.casos`

* **Estado detectado:** Existen **2 casos de prueba** creados durante pruebas funcionales que permanecen activos (`estado_id = 1`, *Abierto*) en producción: `CS-2026-0024` (`nombre_caso = "asdfsdfasdf"`, `region_principal_id = 5`) y `CS-2026-0025` (`nombre_caso = "aaaaaa"`, `region_principal_id = 12`), ambos con `codigo_legado`, `fecha_inicio`, `nivel_conflicto_id` y `tematica_id` en `NULL`.
* **Cambio a ejecutar:** Verificar que no posean hijos en `compromisos`, `alertas_tempranas` ni `documentos` y eliminarlos físicamente (o marcarlos como anulados si tienen trazas en `audit.cambios`) para evitar distorsiones en las vistas `analytics.vw_anexo_02_panorama_regional` y `analytics.vw_casos_estancados`.



### 2. Normalización de `codigo_legado` en los 5 casos creados en Fase 5.2

* **Estado detectado:** Los **5 casos** insertados durante la migración de Fase 5.2 tienen su identificador histórico alojado en `codigo_caso` y mantienen `codigo_legado = NULL`:
* `CS-PRODUCE-2026-021` (`f12bb9cc-88c1-44b6-80ac-b1c1002ee450`) — *Disconformidad de OSPAS de artes pasivas por cuotas de jurel y caballa*.
* `CS-PRODUCE-2026-026` (`e1eccf96-1d2b-4495-86fc-6b135c1a31f2`) — *Convocatoria de nuevo administrador para el DPA San José (Lambayeque)*.
* `CS-PRODUCE-2026-030` (`0d1ed402-1e3f-4c4e-92d8-4ef5d748ca14`) — *Demanda de cancelación de la temporada de pesca de anchoveta por captura juvenil*.
* `CS-PRODUCE-2026-033` (`14254302-ac56-4f60-b0cb-2ac1abda4b55`) — *Mortandad masiva de truchas en piscigranjas de Pariahuanca (Junín)*.
* `CS-PRODUCE-2026-035` (`a769b893-4b9b-43d8-a4f0-897baf0267a6`) — *Impacto Fenómeno El Niño (FEN)*.


* **Cambio a ejecutar:** Copiar `codigo_caso` hacia `codigo_legado` en esas 5 filas (y opcionalmente asignarles correlativo canónico `CS-2026-XXXX` vía `core.secuencia_codigo` si la regla de nomenclatura de producción lo exige).



### 3. Enriquecimiento de los 3 casos diferidos de Fase 5.2 (`CS-PRODUCE-2026-020`, `023`, `032`)

* **Estado detectado:** `out/casos_deferidos.csv` reporta **3 casos diferidos** por posible duplicidad. El cruce contra `core.casos` confirma que los 3 ya existen como registros semilla históricos (`es_seed_historico = true`), mientras que `MD-2026-0020` (`3435e111-ffe7-4c01-b3be-f0fd796f150f`, `codigo_legado = OAIPCS-020`, *Mesa de Trabajo Laguna Punrun*, `es_seed_historico = false`) es un espacio distinto y no debe tocarse:
* `CS-PRODUCE-2026-020` $\rightarrow$ `CS-2026-0013` (`29e86bcf-e3ed-4657-99ea-2be454aaa611`, *Medidas de ordenamiento del recurso bonito*, `Fecha_Inicio = 2026-02-25`, `ID_Ubigeo = DEP-20`, `Pct_Avance = 0.9`, `ID_Riesgos = RIE-002`).
* `CS-PRODUCE-2026-023` $\rightarrow$ `CS-2025-0010` (`bd4ff4cb-7151-4dfa-9024-2984359f3625`, *DPA de Atico*, `Fecha_Inicio = 2025-11-01`, `ID_Ubigeo = DEP-04`, `ID_Provincia = PRO-020`, `ID_Distrito = DIS-0198`, `Pct_Avance = 0.0`, `ID_Riesgos = RIE-003`).
* `CS-PRODUCE-2026-032` $\rightarrow$ `CS-2026-0014` (`75f1de99-b8fa-49f5-bf48-3330c444993f`, *Continuidad de la pesquería de tiburón y permisos CITES*, `Fecha_Inicio = 2026-04-25`, `ID_Ubigeo = DEP-20`, `Pct_Avance = 0.8`, `ID_Riesgos = RIE-002`).


* **Cambio a ejecutar:** Ejecutar `UPDATE` sobre los 3 UUID existentes transfiriendo desde `excel_fact_casos_20_23_32.csv` sus textos de `Descripcion_Riesgo` y `Resumen_Ejecutivo`, `Fecha_Inicio` y metadatos sin duplicar filas.



### 4. Descarte formal de fusión entre `ACT-720` y `ACT-827`

* **Estado detectado:** La auditoría en `curaduria_act_720_827.csv` demuestra que `ACT-720` (`0549e64e-7329-4e0f-9bc5-fc0daba0748c`, *Marcos Salazar Vega*, Vocal, `region_id = 11`, 11 casos) y `ACT-827` (`a9d25434-154a-4073-9f3d-52e3cb144a2a`, *José Fiestas Loconi*, Secretario, `region_id = 20`, 20 casos) son individuos completamente distintos.
* **Cambio a ejecutar:** Cerrar el ticket de curaduría sin fusión y conservar ambos `actor_uid` intactos.



### 5. Blindaje de las 46 columnas 100% `NULL` en tablas madre y sus 9 dependencias en vistas

* **Estado detectado:** Se identificaron **46 columnas 100% `NULL**` en tablas madre (`actores`: 3, `alertas_tempranas`: 10, `casos`: 9, `compromisos`: 14, `demandas`: 7, `hitos_compromiso`: 3). El cruce con `pg_depend` (**312 dependencias de vistas** en `core`, `analytics`, `gis`, `territorio` y `config`) revela que **9 de esas columnas son consumidas por vistas activas**:
* `actores.distrito_id` $\rightarrow$ `core.vw_actor_territorio`.
* `alertas_tempranas.{aprobada_en, aprobada_por, fecha_remision, fecha_validacion, validada_por}` $\rightarrow$ `core.vw_alerta_estado`.
* `casos.fecha_cierre` $\rightarrow$ `analytics.vw_eravisa_survival`.
* `compromisos.{alcance_id, documento_origen_id}` $\rightarrow$ `analytics.vw_anexo_14_seguimiento_compromisos`.


* **Cambio a ejecutar:** Prohibir cualquier `DROP COLUMN` sobre estas 9 columnas (ni sobre las 24 columnas operativas destinadas a flujos de cierre/aprobación/evidencia); evaluar limpieza futura únicamente sobre columnas legado sin dependientes (`demandas.problema_3p`, `propuesta_3p`, `pedido_3p`).



### 6. Asignación territorial unívoca (`region_id`) en 23 actores de `core.actores`

* **Estado detectado:** De los **1,650 actores** en `core.actores`, **918** carecen de `region_id` (`actores_sin_region_inferencia.csv`), pero **23** poseen exactamente **1 región candidata unívoca** derivada de sus participaciones en `casos_actores`, `alertas_actores` o `lugar_actores` (por ejemplo, `ACT-048` *Jaime Castillo Neyra* $\rightarrow$ `region_id = 20`).
* **Cambio a ejecutar:** Ejecutar `UPDATE core.actores` masivo asignando la región única a esos **23** registros.



### 7. Propagación determinista de `caso_id` en `core.demandas` vía `alerta_id`

* **Estado detectado:** De **229 demandas** en `core.demandas`, **199** tienen `caso_id IS NULL`. Sin embargo, **101** de ellas sí poseen `alerta_id IS NOT NULL` (incluyendo **92** demandas procedentes de `historico_sectorista_iaes-*`), y muchas de esas alertas ya tienen `caso_id` asignado en `core.alertas_tempranas`.
* **Cambio a ejecutar:** Propagar `d.caso_id = a.caso_id` mediante `UPDATE core.demandas d FROM core.alertas_tempranas a WHERE d.alerta_id = a.id AND d.caso_id IS NULL AND a.caso_id IS NOT NULL`.



### 8. Verificación y documentación de catálogos de estado (`cat_estados_*`)

* **Estado detectado:** `cat_estados_compromiso` (`1: Vigente_Pendiente`, `2: Vigente_Vencido`, `3: Cumplido`, `4: Desestimado`) y `cat_estados_hito` (`1: Pendiente`, `2: Vencido`, `3: Cumplido`, `4: Desestimado`) presentan simetría completa (4 estados, 2 abiertos y 2 terminales). En `cat_estados_caso` existen `1: Abierto` (`es_activo = true`), `3: Resuelto` (`es_activo = false`) y `4: Archivado` (`es_activo = false`), sin registro con `id = 2`.
* **Cambio a ejecutar:** Documentar la ausencia intencional del `id = 2` (o insertar `2: Latente / Suspendido` si el modelo funcional OAIPCS lo requiere para reactivaciones) sin alterar las FKs existentes.



---

## Fase II — Complejidad Media-Baja: Integridad Relacional Puente, Desambiguación de Alertas `-bis` y DDL/FKs

Esta fase resuelve vínculos relacionales diferidos y endurece restricciones estructurales (`CHECK` y `FOREIGN KEY`) antes de ejecutar procesos masivos de fusión de entidades o ingesta enriquecida.

### 9. Desambiguación y vinculación relacional de alertas `-bis` (`AT-2026-48` y `AT-2026-49`)

* **Estado detectado:** El análisis en `desambiguacion_at_48_49.csv` confirma que ninguno de los dos pares `-bis` es duplicado:
* `AT-2026-48` (`8486c922-cd25-4b83-9e88-c09f4969be5d`, 2026-03-10, `region_id = 15`, `distrito_id = 424`, *Plantón Nacional MYPES — NEC Textil*, vinculada al caso `7c81ab23-62f4-4799-9cd1-9d3cabe2ef0d` y con 3 actores) **$\neq$** `AT-2026-48-bis` (`c9f4ee01-5c7c-4e20-80a3-cb235b93a482`, 2026-04-11, `region_id = 23`, `distrito_id = 545`, *Escalamiento de conflicto en DPA Morro Sama — Tacna*, con `caso_id = NULL` y `0` actores).
* `AT-2026-49` (`68b939ef-3332-4c59-8025-3a6b5448e184`, 2025-11-28, `region_id = 15`, `distrito_id = 425`, *Parque Industrial Ancón*, vinculada al caso `86040c3a-e81e-46ba-a564-f5d7e351c78c` y con 3 actores) **$\neq$** `AT-2026-49-bis` (`7014dccc-5587-4c80-861f-4cbfe6cf02b5`, 2026-12-05, `region_id = 20`, `distrito_id = 618`, *Paro pescadores artesanales Los Órganos — posible bloqueo Panamericana*, con `caso_id = NULL` y `0` actores).


* **Cambio a ejecutar:** Mantener las 4 alertas como registros independientes, asociar `AT-2026-48-bis` y `AT-2026-49-bis` a sus respectivos casos en `core.casos` y poblar sus actores participantes en `core.alertas_actores`.



### 10. Carga de vínculos puente diferidos de Fase 5.2 (30 registros exactos)

* **Estado detectado:** Permanecen pendientes 3 lotes de tablas puente diferidos en Fase 5.2:
* `out/casos_actores_perdidos.csv` (**13 filas**): incluye relaciones con actores fantasma o ausentes en Neon, destacándose `ACT-003` (`act_003_en_db = 0`, ausente también en `BASE_CONFLICTOS_SOCIALES_2026.xlsx`).
* `out/alertas_diferidas.csv` (**5 filas**): vínculos actor–alerta correspondientes a `AT-2026-19` y `AT-2026-24`.
* `out/caso_demandas_diferidas.csv` (**12 filas**): asociaciones caso–demanda pendientes de resolución de `ID_Caso` / `ID_DEMANDA`.


* **Cambio a ejecutar:** Resolver los UUID válidos en Neon, descartar o dar de alta `ACT-003` tras revisión del acta origen, e insertar los 3 lotes con `INSERT ... ON CONFLICT DO NOTHING`.



### 11. Estandarización de los 5 `CHECK` constraints polimórficos `entidad_tipo`

* **Estado detectado:** Los **5/5** constraints polimórficos están activos, pero con dominios heterogéneos: `chk_adjunto_entidad_tipo` solo permite `['alerta', 'documento']`, `chk_envios_comunicacion_entidad_tipo` solo `['caso']`, `chk_medios_entidad_tipo` `['actor', 'local', 'organizacion']`, mientras `chk_notificaciones_entidad_tipo` y `chk_tablero_tarjeta_entidad_tipo` aceptan `['actor', 'alerta', 'caso', 'documento', 'local', 'organizacion']`.
* **Cambio a ejecutar:** Ampliar `chk_adjunto_entidad_tipo` para incorporar `'caso'`, `'compromiso'` y `'reunion'` de modo que el módulo de seguimiento de acuerdos pueda adjuntar actas y evidencias sin violar el constraint.



### 12. Activación masiva de Foreign Keys pendientes y creación de índices `UNIQUE`

* **Estado detectado:** De las **505 FKs** en `core`/`territorio`, quedan pendientes las sentencias generadas en `out/fk_sql/activate_fks.sql` y las bloqueadas por falta de índice `UNIQUE` (`out/fk_requieren_unique.csv`). Adicionalmente, `fk_pendientes.csv` (19 filas) confirma que:
* **10 columnas** corresponden a `anulacion_id` (`casos`, `alertas_tempranas`, `compromisos`, `hitos_compromiso`, `demandas`, `documentos`, `normativas`, `otros_documentos`, `medios`, `caso_cronologia`, `caso_nudo_critico` — 11 tablas en total) que dependen de crear `core.anulaciones` en Fase V.
* **5 columnas** `entidad_id` (`envios_comunicacion`, `notificaciones`, `medios`, `adjunto`, `tablero_tarjeta`) son polimórficas gobernadas por `CHECK` y validación aplicativa.
* **3 columnas** sin precedente directo (`integraciones.entidad_origen_id` polimórfica con 20/20 registros distintos, `cambio_normativo.fila_id` con 0 filas y `output_contracts.query_id` con 0 filas) no deben recibir FK simple.


* **Cambio a ejecutar:** Crear los índices `UNIQUE` faltantes, ejecutar `psql -f out/fk_sql/activate_fks.sql` y registrar las 3 columnas sin precedente como excepciones documentadas del modelo.



---

## Fase III — Complejidad Media (Núcleo Textual y Matching): Automatización con LLM y *Entity Resolution*

Este bloque constituye el **punto de inflexión operativo**: todas estas tareas operan sobre narrativas libres, topónimos embebidos en títulos, variantes ortográficas de personas/gremios y mapeos semánticos donde SQL determinista no basta, pero un pipeline **LLM Producer-Critic con salida estructurada (`Pydantic` / `JSON Schema`)** automatiza entre el 80% y el 95% del trabajo antes de la revisión humana.

### 13. Extracción estructurada a JSON (`riesgos_json` y `acciones_sugeridas_json`) en 7 alertas

* **Estado detectado:** En `alertas_sin_json_detalle.csv` existen **7 alertas** con campos JSON en `NULL` (**4** sin `riesgos_json` y **7** sin `acciones_sugeridas_json`):
* **Con texto narrativo disponible en base (4 alertas):** `AT-2026-49-bis` (tiene texto plano de riesgos y acciones), `AT-2026-38` (`historico_sectorista_iaes-AT-007`, ya tiene `riesgos_json` con 2 ítems `RIE-002` y texto de acciones disponible), `AT-2026-95` (`historico_sectorista_iaes-AT-019`, tiene 2 riesgos en JSON y texto de acciones) y `AT-2026-96` (`historico_sectorista_iaes-AT-020`, tiene 3 riesgos en JSON y texto de acciones).
* **Sin texto narrativo ni JSON (3 alertas):** `AT-2026-91` (`AT-015`), `AT-2026-92` (`AT-016`) y `AT-2026-93` (`AT-017`), que además carecen de `situacion_actual` en `nivel3_alertas_historico_iaes.csv`.


* **Automatización LLM:** Ejecutar un extractor con esquema estricto `list[{orden: int, descripcion: str, nivel_riesgo_codigo: Optional[str]}]` sobre los campos narrativos de las 4 alertas con texto; para `AT-2026-91`, `92` y `93`, extraer previamente el texto fuente desde los documentos/reportes IAES originales.



### 14. Desambiguación territorial (`region_id`, `provincia_id`, `distrito_id`) en 47 alertas y 895 actores

* **Estado detectado:**
* **Alertas (`alertas_territorio_incompleto.csv`):** **5 alertas** carecen de `region_id` (`AT-2026-13`, `AT-2026-44`, `AT-2026-45`, `AT-2026-74`, `AT-2026-93`), **44** de `provincia_id` y **44** de `distrito_id` (**47** registros en total). En **41** de ellas se detectaron topónimos de distrito en el texto, pero aparecen falsos positivos por homonimia léxica (ej. la palabra `"Marco"` en *"en el marco de..."* detectada como distrito *Marco* de Jauja en `AT-2026-50`, `58`, `60`, `66`, `79`, `82`, o `"Santa"` / `"Santa Rosa"` en alertas de Lima/Piura) y alertas macrorregionales con múltiples jurisdicciones (`AT-2026-44`, `AT-2026-55`, `AT-2026-62`, `AT-2026-74`).
* **Actores (`actores_sin_region_inferencia.csv`):** **34 actores** tienen múltiples regiones candidatas en tablas puente y **861** no tienen candidatas en puentes (principalmente funcionarios nacionales de PRODUCE, IMARPE, FONDEPES, SANIPES y PCM).


* **Automatización LLM:** Usar un clasificador NER geográfico con contexto completo (`titulo` + `situacion_actual` + `hechos`) que distinga: (a) **epicentro local único** $\rightarrow$ poblar `region_id`, `provincia_id`, `distrito_id` en `core.alertas_tempranas`; (b) **conflicto macrorregional/nacional** $\rightarrow$ registrar múltiples regiones en `alerta_regiones` y mantener `distrito_id = NULL` cuando corresponda; (c) **funcionarios nacionales** $\rightarrow$ asignar sede central Lima (`region_id = 15`) o marcar alcance nacional según `cargo_actual`.



### 15. *Entity Resolution* y fusión de los 63 grupos homónimos exactos (129 filas) en `core.actores`

* **Estado detectado:** En `actores_homonimos_exactos.csv` existen **63 grupos con `nombre_norm` idéntico (129 registros)**: **47 grupos de `naturaleza = 'persona'` (97 filas)** y **16 grupos de `naturaleza = 'organizacion'` (32 filas)**. Destacan tres patrones críticos:
* **Funcionarios públicos duplicados masivamente en serie `ACT-EST-*`:** *Angella Ivonne Guzmán Alejos* (`ACT-EST-064`/`086`), *Carlos Moulet Cedillo* (`ACT-EST-068`/`090`), *César José Bernabé Pérez* (`ACT-EST-076`/`103`), *Christian Antonio Flores Magino* (`ACT-EST-080`/`107`), *Edgar Quispe Remon* (`ACT-EST-081`/`108`), *Edith Bautista Leon* (`ACT-EST-067`/`089`), *Félix Fabián Puente de la Vega Chumbe* (`ACT-EST-062`/`084`), *Fernando Alarcón Díaz* (3 filas: `ACT-EST-002`/`074`/`101`), *Harriet Jasmine Gómez Moncada* (`ACT-EST-070`/`092`), *Harry Jhon Hawkins Mederos* (`ACT-EST-066`/`088`), *Heberton López Dávila* (`ACT-EST-063`/`085`), *Hugo Castañeda Torres* (`ACT-EST-024`/`040`), *Hugo Vila Gómez* (`ACT-EST-079`/`106`), *José Ernesto Montalva De Falla* (`ACT-EST-075`/`102`), *Lourdes del Pilar Álvarez Chávez* (`ACT-EST-069`/`091`), *Marybel Vidal Matos* (`ACT-EST-078`/`105`), *Mónica Patricia Saavedra Chumbe* (`ACT-EST-072`/`099`), *Patricia Lacey Morales Franco* (`ACT-EST-065`/`087`), *Renato Guevara Carrasco* (`ACT-EST-073`/`100`), *Renzo José Figueroa Palomino* (`ACT-EST-071`/`093`), *Sergio Rodriguez Soria* (`ACT-EST-077`/`104`).
* **Dirigentes sociales y pesqueros duplicados:** *Absalon Asencio Acuña* (`ACT-653`/`654`), *Aldo Panta Paiva* (`ACT-672`/`731`), *Daniel Hermoza Negreiros* (`ACT-648`/`649`), *José Luis Álvarez Saba* (3 filas: `ACT-578`/`641`/`642`), *Néstor Sipion Bernal* (3 filas: `ACT-517`/`521`/`524`), *Walter Sipión Huamanchumo* (`ACT-622` Piura vs. `ACT-628` Lambayeque — requiere validar si es la misma persona o homónimo real), *Luis Díaz* (`ACT-010` Ica vs. `ACT-715` Lima — probable homónimo distinto).
* **Organizaciones duplicadas o mal tipificadas:** *AMPA PAITA* (`ORG-043`/`044`), *Cooperativa Pesquera de Armadores de Altura Parachique* (`ORG-159`/`171`), *Sociedad Nacional de Pesca Artesanal del Perú* (`ORG-205`/`216`), *GORE Callao*, *GORE ICA*, *OSPAS DE MARCONA*, *OSPAS DEL CALLAO*, y registros con `naturaleza = 'organizacion'` que contienen nombres de personas (*"Edgar H.O. Jimenez Caipa"* o *"Armadores de la Industria"* con `cargo_actual = "Fidel Periche"`).


* **Automatización LLM:** Un juez LLM compara pares dentro de cada grupo evaluando `codigo_legado`, `cargo_actual`, `region_id`, casos asociados y membresías, emitiendo decisión estructurada (`FUSIONAR` con `uid_canonico` + `uid_duplicado`, `RECLASIFICAR_NATURALEZA`, o `CONSERVAR_HOMONIMO` para casos como *Luis Díaz*) antes de ejecutar la función transaccional `merge_actores()`.



### 16. Reconciliación semántica de históricos agregados, demandas huérfanas y compromisos sin demanda

* **Estado detectado:**
* `out/historicos_diferidos.csv` (**28 filas**): vínculos actor–caso apuntando a macro-casos históricos `CS-PA-REG` y `CS-PA-INF` que deben mapearse a los casos desagregados vigentes en `core.casos`.
* **Demandas huérfanas (`demandas_sin_caso_id.csv`):** Tras la propagación determinista por `alerta_id` (Ítem 7), persisten **73 demandas** totalmente huérfanas (`caso_id IS NULL` y `alerta_id IS NULL`) y **100** sin `codigo_padre_legado`.
* **Compromisos sin demanda (`nivel3_compromisos_completo.csv`):** De **64 compromisos** totales, **54** tienen `demanda_id IS NULL` (solo 10 vinculados).


* **Automatización LLM:** Búsqueda híbrida (`pgvector` + BM25) seguida de re-ranking LLM para emparejar cada demanda huérfana y cada compromiso contra el catálogo de `core.casos` y `core.demandas` con umbral de confianza auditado.



### 17. Pre-clasificación semántica de casos (62), alertas IAES (22) y organizaciones (343)

* **Estado detectado:**
* **`core.casos` (`nivel3_casos_campos_faltantes.csv`):** **62 casos** tienen metadatos incompletos: `sin_nivel_conflicto_id` (**56**), `sin_fecha_inicio` (**17**), `sin_region_principal_id` (**16**) y `sin_tematica_id` (**7**).
* **Alertas `historico_sectorista_iaes-*` (`nivel3_alertas_historico_iaes.csv`):** De **22 alertas** (`AT-001` a `AT-022`), **8** carecen de `nivel_alerta_id` (`AT-2026-91` a `98`) y **6** de `nivel_riesgo_id` (`AT-2026-37`, `40`, `43`, `91`, `92`, `93`).
* **`core.organizaciones` (`nivel3_organizaciones_completo.csv`):** De **343 organizaciones**, **133** (38.8%) carecen de `tipo_organizacion_id`, **218** (63.6%) de `region_id`, **343/343** (100%) de `estado_ospa` y `fuente_sync`, y `0` figuran como gremio no formalizado.


* **Automatización LLM:** Clasificación automática de `tematica_id`, `nivel_conflicto_id`, `nivel_riesgo_id`, `nivel_alerta_id` y `tipo_organizacion_id` (infiriendo desde `razon_social`: *Asociación*, *Sindicato*, *Cooperativa*, *Gremio*, *Comité*, *Federación*, *Colectivo no formalizado*) entregando propuestas con justificación para aprobación rápida OAIPCS.



### 18. Síntesis y desdoblamiento lingüístico de hitos observados por redacción

* **Estado detectado:** En `revision_hitos_oaipcs.xlsx` se detectaron **3 hitos** con anomalías textuales estructurales:
* `CS-2025-0004_C002_H001` (`TEXTO_NARRATIVO_EXTENSO`, `estado_id = 6`): contiene un informe cronológico de 3 párrafos relatando invitaciones y reuniones con gremios de Sechura y Parachique en lugar de un entregable verificable.
* `CS-2024-0003_C001_H001` y `CS-2026-0018_C001_H001` (`PLACEHOLDER_HITO_GENERICO`, `estado_id = 1`): contienen únicamente el literal `"Hito 1"`.


* **Automatización LLM:** Para `CS-2025-0004_C002_H001`, extraer la acción verificable concreta y mover la crónica a `core.caso_cronologia`; para los 2 placeholders `"Hito 1"`, redactar la propuesta de hito a partir de `accion_compromiso` del compromiso padre.



---

## Fase IV — Complejidad Media-Alta: Validación Institucional OAIPCS (*Human-in-the-Loop*)

Esta fase requiere criterio sustantivo de los sectoristas y especialistas de la OAIPCS (PRODUCE), ya que involucra fechas reales de cumplimiento administrativo, asignación de funcionarios responsables y enlaces documentales oficiales.

### 19. Subsanación funcional de los 45 hitos observados (`revision_hitos_oaipcs.xlsx`)

* **Estado detectado:** Además de los 3 hitos textuales del Ítem 18, permanecen **42 hitos** con inconsistencias de gestión:
* **41 hitos** marcados como `CUMPLIDO_SIN_FECHA_REAL` (incluyendo hitos históricos de `CS-2012-0001`, `CS-2017-0001`, `CS-2022-0002`, `CS-2024-0001/0002/0004`, `CS-2025-0001/0006/0007/0008`).
* **1 hito** marcado como `ESTADO_PENDIENTE_CON_FECHA_REAL` (`CS-2025-0002_C001_H001`, *Gestión y obtención de financiamiento MEF / APM 2027-2028*, con `estado_id = 1`, `fecha_vencimiento = 2026-06-01` y `fecha_real = 2026-06-01`).


* **Cambio a ejecutar:** Sesión de validación con sectoristas OAIPCS para consignar `fecha_real` y `link_evidencia` en los 41 hitos cumplidos y corregir el estado o limpiar `fecha_real` en `CS-2025-0002_C001_H001`.



### 20. Asignación de responsables y atributos de gestión en compromisos (56) e hitos (118)

* **Estado detectado:**
* En `core.compromisos` (**56 filas activos**: 19 *Vigente_Vencido*, 18 *Vigente_Pendiente*, 18 *Cumplido*, 1 *Desestimado*), el **100%** tiene `unidad_responsable_id = 1`, `tipo_compromiso = 'Actividad'`, `origen_dato = 'MANUAL'`, `asumido_ministro = false` y `NULL` en `punto_focal_usuario_id`, `punto_focal_texto`, `nivel_gobierno`, `clasificacion_alcance`, `formal_verbal` y `criterios_smart`.
* En `core.hitos_compromiso` (**118 filas**: 60 Cumplidos, 43 Vencidos, 14 Pendientes, 1 Desestimado), el **100% (118/118)** tiene `responsable_usuario_id = NULL` y `responsable_texto = NULL` (`mapeables_automatico_a_usuarios = 0`).


* **Cambio a ejecutar:** Mapear los puntos focales y unidades orgánicas reales (`DGPA`, `DGA`, `FONDEPES`, `SANIPES`, `IMARPE`, `PNDP`, `DVMYPE`) desde `DIM_Punto_Focal` / `DIM_Unidades_Organicas_Responsa` hacia `core.usuarios` y `cat_unidades_organicas`.



### 21. Completitud operativa de las 21 mesas de diálogo y enlaces documentales

* **Estado detectado:** Las **21 mesas de diálogo** (`core.mesas_dialogo`) tienen **0 nulos** en campos estructurales (`codigo`, `titulo`, `base_legal`, `estado_vigencia`, `rol_produce`, `caso_id`), pero presentan vacíos operativos en `link_evidencia` (**19/21**), `fecha_instalacion` (**18/21**), `prorrogas_modificatorias` (**12/21**), `doc_designacion` (**11/21**), `fecha_fin_vigencia` (**8/21**), `fecha_norma` (**6/21**) y `sectorista_usuario_id` (**5/21**). Asimismo, `casos.link_reporte_pdf`, `casos.link_analisis_caso` y `compromisos.evidencia_cumplimiento_uri` están al **100% `NULL**`.
* **Cambio a ejecutar:** Vincular los enlaces institucionales de repositorio (Drive/SGD) y completar fechas de instalación y sectoristas responsables en las 21 mesas.



---

## Fase V — Complejidad Alta: Arquitectura Transaccional, Cascada de Anulaciones, PII y Auditoría

Esta fase abarca cambios críticos de esquema, triggers transaccionales y cumplimiento normativo de protección de datos personales (Ley N.° 29733), por lo que debe ejecutarse al final con pruebas de regresión completas.

### 22. Creación de `core.anulaciones` y saneamiento de 7 alertas activas en casos anulados

* **Estado detectado:** La tabla `core.anulaciones` **no existe aún** (`existe_core_anulaciones = false`), aunque `core.secuencia_codigo` ya está operativa y **11 tablas** (`casos`, `alertas_tempranas`, `compromisos`, `hitos_compromiso`, `demandas`, `documentos`, `normativas`, `otros_documentos`, `medios`, `caso_cronologia`, `caso_nudo_critico`) ya contienen la columna `anulacion_id`. En paralelo, la auditoría detectó **7 alertas activas vinculadas a un caso anulado** (`alertas_activas_en_caso_anulado = 7`), mientras `demandas_activas_en_caso_anulado = 0`.
* **Cambio a ejecutar:** Crear `core.anulaciones` (con campos de trazabilidad, motivo, norma/acta sustento, `anulado_por`, `anulado_en`, `revertido_por`, `revertido_en`), activar las 11 FKs de `anulacion_id` y sanear las **7 alertas** (anulándolas en cascada o reasignándolas a su caso canónico vigente).



### 23. Implementación de triggers de integridad en cascada para anulaciones y gobernanza

* **Estado detectado:** Aunque actualmente hay **0** alertas públicas sin `validada_por`, **0** remitidas sin `aprobada_por` y **0** anuladas sin `anulacion_id`, la ausencia de triggers en base permite que un caso sea anulado dejando alertas o compromisos hijos activos.
* **Cambio a ejecutar:** Desplegar trigger `AFTER UPDATE OF anulado_en ON core.casos` que propague o bloquee la anulación mientras existan hijos activos sin resolución explícita, y añadir `CHECK` constraints de transición de estado (`visibilidad = 'publica' => validada_por IS NOT NULL`).



### 24. Cifrado y migración de 166 contactos en texto plano desde `core.actores`

* **Estado detectado:** En la tabla maestra `core.actores` permanecen expuestos **163 correos electrónicos** y **3 teléfonos** en texto plano.
* **Cambio a ejecutar:** Ejecutar script Python transaccional que cifre esos **166 valores** hacia `core.actor_datos_personales` (`email_cifrado`, `telefono_cifrado`), registre `base_legal_id` y nulifique las columnas de contacto plano en `core.actores`.



### 25. Purga de columnas heredadas en texto plano en `core.actor_datos_personales`

* **Estado detectado:** Sobre **803 filas** en `core.actor_datos_personales`, ya están cifrados **597** `dni_cifrado` / `dni_hmac` (paridad exacta), **562** `telefono_cifrado` y **117** `email_cifrado`, pero coexisten las columnas heredadas en texto plano (`dni`, `email`, `telefono_alt`, `telefono_raw`, `telefono_contacto`).
* **Cambio a ejecutar:** Auditar que ningún servicio backend ni vista analítica lea las columnas planas (verificando que toda consulta pase por `core.v_actor_datos_personales_seguro`), completar el cifrado de cualquier fila remanente no migrada y nulificar/eliminar las columnas en texto plano.



### 26. Consolidación del esquema de auditoría (`audit.*`) y congelamiento de `legacy.log_accesos`

* **Estado detectado:** Operan **5 tablas de auditoría** dispersas (`audit.cambios`, `audit.datos_personales_acceso`, `audit.descargas`, `core.log_accesos` y `legacy.log_accesos`).
* **Cambio a ejecutar:** Centralizar toda escritura nueva de accesos y descargas en `audit.datos_personales_acceso` y `audit.descargas`, redirigir o unificar `core.log_accesos` y revocar permisos `INSERT/UPDATE/DELETE` sobre `legacy.log_accesos` dejándola como histórico de solo lectura.



---

## Instrucciones Operativas: Qué Ejecutar a Continuación

1. **Sprint 1 — Script SQL Determinista (Fases I y II, Ítems 1–12):**
* Tomar snapshot de seguridad en Neon (`pg_dump --schema=core --schema=territorio`).
* Ejecutar en una única transacción (`BEGIN; ... COMMIT;`) la eliminación de `CS-2026-0024` y `CS-2026-0025`, el relleno de `codigo_legado` en los 5 casos nuevos, el `UPDATE` de enriquecimiento de `CS-2026-0013`, `CS-2025-0010` y `CS-2026-0014`, el `UPDATE` de `region_id` en los **23 actores** unívocos y la propagación de `caso_id` hacia `core.demandas` vía `alerta_id`.
* Ampliar `chk_adjunto_entidad_tipo`, crear los índices `UNIQUE` faltantes y aplicar `psql -f out/fk_sql/activate_fks.sql`.


2. **Sprint 2 — Pipeline Batch LLM Producer-Critic (Fase III, Ítems 13–18):**
* Construir un script Python modular (`pipeline_curaduria_llm.py`) con validación `Pydantic` y salidas estructuradas en JSON que procese en paralelo:
1. Parseo a JSON de riesgos y acciones de las **7 alertas** incompletas (`AT-2026-38`, `49-bis`, `91`, `92`, `93`, `95`, `96`).
2. Clasificación territorial (`region_id`, `provincia_id`, `distrito_id`) de las **47 alertas** con ubigeo incompleto y los **895 actores** sin región resuelta.
3. Evaluación por pares de los **63 grupos homónimos** (`actores_homonimos_exactos.csv`) generando el plan de fusión `plan_merge_actores.json` para ejecutar `merge_actores()` en transacción controlada.
4. Emparejamiento semántico de las **73 demandas huérfanas**, los **28 vínculos históricos** `CS-PA-REG/INF` y los **54 compromisos sin `demanda_id**`, más la pre-clasificación de los **62 casos** y **343 organizaciones**.




3. **Sprint 3 — Paquete de Validación OAIPCS (Fase IV, Ítems 19–21):**
* Exportar un libro Excel consolidado con 4 pestañas (`Hitos_45`, `Compromisos_56`, `Organizaciones_133`, `Mesas_21`) ya pre-llenado con las sugerencias del Sprint 2 para que los sectoristas OAIPCS completen únicamente `fecha_real`, `responsable_usuario_id`, `unidad_responsable_id` y `link_evidencia`, e ingestar el retorno mediante script idempotente.


4. **Sprint 4 — Cierre Arquitectónico y Seguridad PII (Fase V, Ítems 22–26):**
* Desplegar la migración DDL `00X_anulaciones_y_cascada.sql` creando `core.anulaciones`, activando las 11 FKs de `anulacion_id`, sanear las **7 alertas activas en caso anulado** y activar los triggers de cascada.
* Ejecutar el worker de cifrado PII para migrar los **163 emails** y **3 teléfonos** planos de `core.actores`, purgar las columnas planas heredadas de `core.actor_datos_personales` y congelar `legacy.log_accesos`.
