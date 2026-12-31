#ifndef ARRG_COLONNA
#define ARRG_COLONNA
#include "Riva.hlsl"
// Una colonna d'acqua contro la scogliera. La leggono la colonna stessa e gli spruzzi, che nascono dalla sua cima: così la schiuma è quella in cui la colonna si rompe.
#define PESO 8.5
float4 Caso(float3 p) { float4 q = frac(p.xyzx * float4(.1031, .103, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return frac((q.xxyz + q.yzzw) * q.zywx); }
struct Getto { bool vivo; float2 p, fuori, lungo; float t, spinta, larga, grossa, forza, seme, apre; };
Getto Colonna(float4 r) {
    Getto c = (Getto)0; c.fuori = float2(sin(r.z), cos(r.z)); c.lungo = float2(c.fuori.y, -c.fuori.x); float4 h = Caso(float3(7, r.xy)); if (r.w <= .35 || h.z > .62) return c; // poche e larghe: tante una sull'altra diventerebbero un muro bianco
    c.p = r.xy + c.lungo * (h.y - .5); float giro = GiroV(c.p) + .17, numero = floor(giro); c.grossa = Grossa(c.p, numero - 1); float4 g = Caso(float3(311, numero % 977, r.x + r.y));
    c.t = frac(giro) / GIRI_AL_SECONDO - g.w * .3; c.vivo = g.x < .62 + c.grossa * .38; c.forza = .74 + .4 * c.grossa; c.spinta = (5 + 2.6 * g.y) * c.forza; c.larga = (1.5 + g.z) * (.8 + .4 * c.grossa); c.seme = g.x * 37 + numero % 97 * .37; c.apre = .35 + 1.1 * g.z; return c;
}
/// Quanto spinge a u metà larghezze dal centro: una cupola, più bassa ai lati.
float Spinta(Getto c, float u) { return c.spinta * sqrt(max(.02, 1 - u * u * u * u)) * (1 - .3 * u * u) * (.9 + .2 * RumoreV((c.p + c.lungo * u * c.larga) * .35 + c.seme)); }
float Alta(float spinta, float t) { return max(0, spinta * t - .5 * PESO * t * t); }
/// Quanto sta fuori dalla roccia, a su parti della sua altezza.
float Sporge(Getto c, float u, float su, float eta, float t) { float pancia = 1 - u * u; return .1 + pancia * (.55 + .25 * c.grossa) * (1 - .45 * su) + pow(1 - su, 3) * .7 * (1 - eta) + su * su * c.apre * t; }
#endif
