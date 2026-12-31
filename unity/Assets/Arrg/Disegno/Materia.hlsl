#ifndef ARRG_MATERIA
#define ARRG_MATERIA
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
#include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
#include "Riva.hlsl"

CBUFFER_START(UnityPerMaterial)
    half4 _Luce; half _Copre, _Lati;
CBUFFER_END
TEXTURE2D(_Pose); TEXTURE2D(_Versi); float _Righe, _RocceBagnate;
#if defined(_PERSONA)
Texture2D _Persona;
uint4 PersonaDi(uint2 qui) { uint4 a = uint4(round(_Persona.Load(int3(qui.x * 2, qui.y, 0)) * 255)), b = uint4(round(_Persona.Load(int3(qui.x * 2 + 1, qui.y, 0)) * 255)); return uint4(a.xz + a.yw * 256, b.xz + b.yw * 256); }
 float4 _PersonaDa, _PersonaSu;
TEXTURE2D_ARRAY(_PersonaColore); SAMPLER(sampler_PersonaColore); TEXTURE2D_ARRAY(_PersonaRilievo); SAMPLER(sampler_PersonaRilievo);

float3 VersoDa(uint w) {
    float2 e = float2(w & 255, w >> 8) / 127.5 - 1; float3 n = float3(e, 1 - abs(e.x) - abs(e.y));
    float t = saturate(-n.z); n.xy -= float2(n.x >= 0 ? t : -t, n.y >= 0 ? t : -t); return normalize(n);
}
#endif
#if defined(_PERSONA) || defined(_COTTA) || defined(_COTTAVELO)
// Il rilievo senza tangenti: si ricavano da come cambia l'immagine da un punto all'altro dello schermo.
half3 Rilievo(float3 ws, float2 uv, half3 n, half3 ts) {
    float3 px = ddx(ws), py = ddy(ws); float2 ux = ddx(uv), uy = ddy(uv);
    float3 a = cross(py, n), b = cross(n, px); float verso = dot(px, a) < 0 ? -1 : 1;
    float3 t = (a * ux.x + b * uy.x) * verso, k = (a * ux.y + b * uy.y) * verso;
    float s = rsqrt(max(max(dot(t, t), dot(k, k)), 1e-12)); return normalize(t * s * ts.x + k * s * ts.y + n * ts.z);
}
#endif

#if defined(_COTTA) || defined(_COTTAVELO)
TEXTURE2D(_CottaColore); SAMPLER(sampler_CottaColore); TEXTURE2D(_CottaRilievo); TEXTURE2D(_CottaOrm);
#endif

// Ciò che cambia da una copia all'altra dello stesso modello.
UNITY_INSTANCING_BUFFER_START(Copie)
#if defined(_PADRONE)
    UNITY_DEFINE_INSTANCED_PROP(float4, _ColoreA)  // vele
    UNITY_DEFINE_INSTANCED_PROP(float4, _ColoreB)  // fascia ed emblema
    UNITY_DEFINE_INSTANCED_PROP(float4, _ColoreC)  // bandiera
#endif
#if defined(_POSE) || defined(_PERSONA)
    UNITY_DEFINE_INSTANCED_PROP(float4, _Istante)  // posa di adesso, prossima, quanto si è a metà
#endif
UNITY_INSTANCING_BUFFER_END(Copie)

struct A {
    float3 p : POSITION; float3 n : NORMAL; float4 t : TANGENT; half4 c : COLOR;
    float2 uv : TEXCOORD0; float4 k : TEXCOORD1; float2 e : TEXCOORD2;
    UNITY_VERTEX_INPUT_INSTANCE_ID
};
struct V {
    float4 cs : SV_POSITION; float4 uv : TEXCOORD0; float3 ws : TEXCOORD1; half3 n : TEXCOORD2; half4 t : TEXCOORD3; half4 c : COLOR;
    nointerpolation half2 k : TEXCOORD4;
#if defined(_FOGLIA)
    float3 calma : TEXCOORD7; // dove sarebbe senza il vento: le ombre si fanno e si leggono qui, altrimenti a ogni fotogramma le foglie si accendono e si spengono
#endif
#if defined(_PADRONE)
    nointerpolation half3 fascia : TEXCOORD5; nointerpolation half3 tela : TEXCOORD6;
#endif
};

// k.z = quanto si piega (metri), k.w = quanto freme
float3 Vento(float3 ws, float2 w) {
    float t = _Ora, f = dot(ws.xz, float2(.23, .31)), s = sin(t * 1.1 + f) * .6 + sin(t * 2.3 + f * 2.1) * .3;
    ws.xz += float2(-.86, .5) * s * w.x; ws.y -= abs(s) * w.x * .15;
    return ws + float3(sin(t * 7 + ws.x * 9), sin(t * 6.1 + ws.z * 8), sin(t * 8.3 + ws.y * 9)) * .02 * w.y;
}
V Prepara(A i) {
    V o = (V)0; UNITY_SETUP_INSTANCE_ID(i);
#if defined(_PERSONA)
    float4 q = UNITY_ACCESS_INSTANCED_PROP(Copie, _Istante); int2 id = int2(i.k.zw + .5), r = int2(q.xy + .5) * (int)_Righe;
    uint4 da = PersonaDi(uint2(id.x, id.y + r.x)), a = PersonaDi(uint2(id.x, id.y + r.y));
    i.p = _PersonaDa.xyz + lerp(float3(da.xyz), float3(a.xyz), q.z) / 65535 * _PersonaSu.xyz; i.n = lerp(VersoDa(da.w), VersoDa(a.w), q.z);
    o.ws = TransformObjectToWorld(i.p);
#elif defined(_POSE)
    float4 q = UNITY_ACCESS_INSTANCED_PROP(Copie, _Istante); int2 id = int2(i.k.zw + .5), r = int2(q.xy + .5) * (int)_Righe;
    i.p += lerp(LOAD_TEXTURE2D_LOD(_Pose, int2(id.x, id.y + r.x), 0).xyz, LOAD_TEXTURE2D_LOD(_Pose, int2(id.x, id.y + r.y), 0).xyz, q.z);
    i.n += lerp(LOAD_TEXTURE2D_LOD(_Versi, int2(id.x, id.y + r.x), 0).xyz, LOAD_TEXTURE2D_LOD(_Versi, int2(id.x, id.y + r.y), 0).xyz, q.z);
    o.ws = TransformObjectToWorld(i.p);
#else
    o.ws = Vento(TransformObjectToWorld(i.p), i.k.zw);
#if defined(_FOGLIA)
    o.calma = TransformObjectToWorld(i.p);
#endif
#endif
    o.n = TransformObjectToWorldNormal(i.n); o.t = half4(TransformObjectToWorldDir(i.t.xyz), i.t.w * GetOddNegativeScale());
    o.uv = float4(i.uv, i.e); o.k = i.k.xy;
    if (_RocceBagnate > .5 && abs(i.k.x - 17) < .5 && i.k.y < .5 && UNITY_MATRIX_M._m13 < .2) o.k.y = -1; // scogli piantati nel mare: le onde li bagnano
    o.c = half4(i.c.rgb * i.c.rgb, i.c.a);
#if defined(_PADRONE)
    if (i.k.y > .5 && i.k.y < 3.5) o.c.rgb *= 2 * (i.k.y < 1.5 ? UNITY_ACCESS_INSTANCED_PROP(Copie, _ColoreA) : i.k.y < 2.5 ? UNITY_ACCESS_INSTANCED_PROP(Copie, _ColoreB) : UNITY_ACCESS_INSTANCED_PROP(Copie, _ColoreC)).rgb;
    o.fascia = UNITY_ACCESS_INSTANCED_PROP(Copie, _ColoreB).rgb; o.tela = UNITY_ACCESS_INSTANCED_PROP(Copie, _ColoreA).rgb;
    half chiara = dot(o.fascia, .33); if (abs(chiara - dot(o.tela, .33)) < .15) o.tela = chiara < .3 ? half3(.9, .82, .65) : half3(.03, .03, .03);
#endif
    return o;
}
// Gli edifici che coprono il difetto che si sta guardando nel debug: non si disegnano, resta la loro ombra.
float4 _Nascosti[8]; int _NascostiQuanti;
V Punta(A i) {
    V o = Prepara(i); o.cs = TransformWorldToHClip(o.ws);
#if !defined(_PERSONA) && !defined(_POSE)
    UNITY_BRANCH if (_NascostiQuanti > 0) {
        float2 base = float2(UNITY_MATRIX_M._m03, UNITY_MATRIX_M._m23);
        for (int k = 0; k < _NascostiQuanti; k++) if (distance(base, _Nascosti[k].xy) < .05) o.cs = float4(2, 2, 2, 1);
    }
#endif
    return o; }

// I modelli semplificati si vedono da lontano: superfici più piccole e, per quelli più lontani, niente rilievo né riflessi.
#if defined(_LONTANO)
#define GRANA 1.5
#else
#define GRANA 0
#endif
half4 Tinta(V i) { return SAMPLE_TEXTURE2D_ARRAY_BIAS(_Tinte, sampler_Tinte, i.uv.xy, i.k.x, GRANA); }
void Buca(V i) {
#if defined(_FOGLIA)
    clip(Tinta(i).a - .42);
#endif
}
#endif
