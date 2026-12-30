// Gli spruzzi della grafica più alta: quelli che la prua alza navigando e quelli delle onde che si rompono sulla costa.
// Il computer dice solo dove sono le navi e i pezzi di costa in vista: quando parte ogni goccia, dove va e quando cade lo calcola la scheda grafica.
Shader "Arrg/Spruzzi" {
    Properties { _Costa("0 navi, 1 costa", Float) = 0 }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+38" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #include "Riva.hlsl"
            #include "Gocce.hlsl"
            float _Costa, _OraNavi; float4 _Dove[64], _Scafo[64]; float _Corsa[64];
            StructuredBuffer<float4> _Coste; // x, z, verso del largo in radianti, quanto è di scoglio
            struct V { float4 cs : SV_POSITION; float2 qui : TEXCOORD0; nointerpolation half4 c : COLOR; nointerpolation float3 k : TEXCOORD1; }; // k: età, caso, 1 se è nebbiolina
            float4 Caso(float3 p) { float4 q = frac(p.xyzx * float4(.1031, .103, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return frac((q.xxyz + q.yzzw) * q.zywx); }

            /// Mezza larghezza dello scafo al pelo dell'acqua: la stessa forma di Scafo.shader.
            float Fianco(float y, float lungo, float largo) { float k = saturate(2 * y / lungo); return abs(y) > lungo * .5 ? 0 : largo * .88 * pow(max(0, 1 - pow(k, 2.1)), .72); }

            V Punta(uint v : SV_VertexID, uint n : SV_InstanceID) {
                V o = (V)0; o.cs = float4(2, 2, 2, 1); uint k = v / 6; v %= 6; bool nebbia = k % 6 == 0;
                float2 a = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1); float t, vita, grande, fitto; float2 p, va; float alto, su, cade = 9;
                if (_Costa < .5) {
                    float4 d = _Dove[n], s = _Scafo[n]; float lungo = s.x, largo = s.y, corsa = _Corsa[n], veloce = saturate(corsa / 9); if (corsa < 1.5) return o;
                    float4 h = Caso(float3(k, n * 7 + 3, 1)); vita = (.55 + h.x * .75) * (nebbia ? 1.3 : 1) * (.7 + largo * .12); float giro = _OraNavi / vita + h.y, ciclo = floor(giro); t = frac(giro) * vita;
                    h = Caso(float3(k, n * 7 + 3, ciclo % 977 + 5)); float4 g = Caso(float3(k + 400, ciclo % 977, n));
                    // La prua beccheggia: quando ricade nell'onda l'acqua si alza a ventaglio.
                    float batte = .35 + .85 * smoothstep(-.1, .9, sin(((_OraNavi - t) * 1.3 + s.w) * .8 + .6)), forza = veloce * veloce * (.55 + largo * .22) * batte; if (forza < .03 || h.w > .25 + forza) return o;
                    float lato = k & 1 ? 1 : -1, dietro = h.x * h.x * lungo * .34, fianco = Fianco(lungo * .5 - dietro, lungo, largo);
                    float2 parte = float2(lato * (fianco + .12), lungo * .5 - dietro), spinta = float2(lato * (1.2 + 4.2 * h.y) * sqrt(forza), corsa * (.55 + .25 * h.z)); // la goccia corre ancora un po' con la nave
                    alto = .15; su = (2 + 5 * g.x * g.x + 1.4 * g.y) * sqrt(forza) * (1 - .6 * dietro / (lungo * .34)); if (nebbia) { su *= .6; cade = 3; }
                    float2 qui = parte + spinta * t - float2(0, corsa * t);
                    qui.x = lato * max(abs(qui.x), Fianco(qui.y, lungo, largo) + .1 + h.y * .25); // scivola lungo lo scafo che si allarga: mai sopra il ponte
                    float si = sin(d.z), co = cos(d.z); p = d.xy + float2(si, co) * qui.y + float2(co, -si) * qui.x; va = float2(si, co) * spinta.y + float2(co, -si) * spinta.x;
                    grande = nebbia ? lerp(.2, .95, frac(giro)) * (.6 + forza * .5) : (.018 + .05 * g.z * g.z * g.z) * (.8 + forza * .4); fitto = (nebbia ? .36 * saturate(forza * 1.4) : .95) * d.w;
                } else {
                    float4 r = _Coste[n]; float2 fuori = float2(sin(r.z), cos(r.z)), lungo = float2(fuori.y, -fuori.x); float4 h = Caso(float3(k, r.xy)); bool scoglio = r.w > .35;
                    // Sulla sabbia le gocce saltano dalla cresta che si rompe, sugli scogli da dove l'onda sbatte.
                    float via = scoglio ? .8 + h.x * 2.2 : .9 + h.x * 3; p = r.xy + fuori * via + lungo * (h.y - .5) * 1.4; float giro = GiroV(p) + via / 7.5, numero = floor(giro), grossa = Grossa(p, numero - 1);
                    float4 g = Caso(float3(k + 300, numero % 977, r.x + r.y)); t = frac(giro) / GIRI_AL_SECONDO - g.w * (scoglio ? .35 : .1); vita = (scoglio ? 1.7 : .7) * (nebbia ? 1.3 : 1);
                    if (t < 0 || t > vita || g.x > .15 + grossa * (scoglio ? 1 : .75)) return o;
                    float forza = .35 + .65 * grossa; alto = scoglio ? .1 : .2; su = scoglio ? (2.6 + 6.4 * g.y * g.y + 1.4 * g.z) * forza : (.6 + 1.7 * g.y) * forza; if (nebbia) { su *= .55; cade = 2.4; }
                    va = fuori * (scoglio ? .3 + g.z * 1.5 : -1.1 - g.z * 1.2) + lungo * (h.z - .5) * 1.6; p += va * t;
                    grande = nebbia ? lerp(.35, scoglio ? 1.9 : 1, t / vita) * forza : (.02 + .055 * h.w * h.w * h.w) * (scoglio ? 1.25 : .9); fitto = nebbia ? (scoglio ? .6 : .3) : .95;
                }
                float y = alto + su * t - .5 * cade * t * t; if (y < 0 && !nebbia) return o;
                float eta = t / vita; float3 ws = float3(-p.x, max(y, .1), p.y), vs = TransformWorldToView(ws); float4 centro = TransformWorldToHClip(ws); float2 q = a;
                if (!nebbia) { float2 dir = mul((float3x3)UNITY_MATRIX_V, float3(-va.x, su - cade * t, va.y)).xy; float l = length(dir); dir = l > .01 ? dir / l : float2(0, 1); q = float2(-dir.y, dir.x) * a.x + dir * a.y * (1 + min(l * .12, 2.5)); }
                vs += float3(q * grande, nebbia ? grande : .1); o.cs = mul(UNITY_MATRIX_P, float4(vs, 1)); o.qui = a; o.k = float3(eta, frac(k * .618 + n * .37), nebbia);
                o.c = half4(Vela(half3(1.35, 1.48, 1.48) * LuceQui(ws, centro), ws), fitto * (1 - Foschia(p) * .9)); return o;
            }
            half4 Colore(V i) : SV_Target {
                float r = length(i.qui), eta = i.k.x;
                if (i.k.z > .5) { // nebbiolina: un ciuffo che si sfilaccia
                    half3 b = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, i.qui * .12 + i.k.y * float2(7.3, 3.1)).rgb; half fine = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, i.qui * .34 + i.k.y * float2(3.7, 9.1)).b;
                    half a = smoothstep(.15 + eta * .5, .8 + eta * .5, 1 - r * r + (b.b * .55 + fine * .45 - .5) * 1.7) * smoothstep(0, .12, eta) * (1 - eta) * i.c.a * (1 - smoothstep(.85, 1, r)); return half4(i.c.rgb * (.85 + .2 * i.qui.y) * a, a);
                }
                half a = (1 - smoothstep(.6, 1, r)) * i.c.a * min(1, (1 - eta) * 4); return half4(i.c.rgb * (.8 + .4 * i.qui.y) * a, a);
            }
            ENDHLSL
        }
    }
}
