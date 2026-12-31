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
            #include "Colonna.hlsl"
            #include "Gocce.hlsl"
            float _Costa, _OraNavi; float4 _Dove[64], _Scafo[64]; float _Corsa[64]; int _QuanteFerme; float4 _Ferma[8], _FermaScafo[8];
            StructuredBuffer<float4> _Coste; // x, z, verso del largo in radianti, quanto è di scoglio
            struct V { float4 cs : SV_POSITION; float3 qui : TEXCOORD0; nointerpolation half4 c : COLOR; nointerpolation float3 k : TEXCOORD1; }; // k: età, caso, 1 se è nebbiolina

            /// Mezza larghezza dello scafo al pelo dell'acqua: la stessa forma di Scafo.shader.
            float Fianco(float y, float lungo, float largo) { float k = saturate(2 * y / lungo); return abs(y) > lungo * .5 ? 0 : largo * .88 * pow(max(0, 1 - pow(k, 2.1)), .72); }

            V Punta(uint v : SV_VertexID, uint n : SV_InstanceID) {
                V o = (V)0; o.cs = float4(2, 2, 2, 1); uint k = v / 6; v %= 6; bool nebbia = k % (_Costa < .5 ? 5 : 3) == 0;
                float2 a = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1); float t, vita, grande, fitto; float2 p, va; float alto, su, cade = 9, tira = 1.8;
                if (_Costa < .5) {
                    tira = .05;
                    float4 d = _Dove[n], s = _Scafo[n]; float lungo = s.x, largo = s.y, corsa = _Corsa[n], veloce = saturate(corsa / 9); if (corsa < 1.5) return o;
                    float4 h = Caso(float3(k, n * 7 + 3, 1)); vita = (.55 + h.x * .75) * (nebbia ? .7 : 1) * (.7 + largo * .12); float giro = _OraNavi / vita + h.y, ciclo = floor(giro); t = frac(giro) * vita;
                    h = Caso(float3(k, n * 7 + 3, ciclo % 977 + 5)); float4 g = Caso(float3(k + 400, ciclo % 977, n));
                    // La prua beccheggia: quando ricade nell'onda l'acqua si alza a ventaglio.
                    float batte = .62 + .6 * smoothstep(-.1, .9, sin(((_OraNavi - t) * 1.3 + s.w) * .8 + .6)), forza = veloce * veloce * (.55 + largo * .22) * batte; if (forza < .03 || h.w > .25 + forza) return o;
                    float lato = k & 1 ? 1 : -1, dietro = h.x * h.x * lungo * .34, fianco = Fianco(lungo * .5 - dietro, lungo, largo);
                    float2 parte = float2(lato * (fianco + .12), lungo * .5 - dietro), spinta = float2(lato * (1.8 + 4 * h.y) * sqrt(forza), corsa * (.55 + .25 * h.z)); // la goccia corre ancora un po' con la nave
                    alto = .15; su = (2 + 5 * g.x * g.x + 1.4 * g.y) * sqrt(forza) * (1 - .6 * dietro / (lungo * .34)) * lerp(.65, 1, saturate((largo - .8) / 1.6)); /* da una barca bassa l'acqua si alza meno: non deve salire a bordo */ if (nebbia) { su *= .55; cade = 7; }
                    float2 qui = parte + spinta * t - float2(0, corsa * t);
                    qui.x = lato * max(abs(qui.x), Fianco(qui.y, lungo, largo) + .1 + h.y * .25 + (nebbia ? .35 : 0)); // scivola lungo lo scafo che si allarga: mai sopra il ponte
                    float si = sin(d.z), co = cos(d.z); p = d.xy + float2(si, co) * qui.y + float2(co, -si) * qui.x; va = float2(si, co) * spinta.y + float2(co, -si) * spinta.x;
                    grande = nebbia ? lerp(.16, .5, frac(giro)) * (.6 + forza * .5) : (.01 + .018 * g.z * g.z * g.z) * (.8 + forza * .4); fitto = (nebbia ? .9 * saturate(forza * 1.4) : .95) * d.w;
                } else {
                    float4 r = _Coste[n]; float2 fuori = float2(sin(r.z), cos(r.z)), lungo = float2(fuori.y, -fuori.x); float4 h = Caso(float3(k, r.xy)); bool scoglio = r.w > .35; if (r.w < 0) return o;
                    // Sulla sabbia le gocce saltano dalla cresta che si rompe, sugli scogli da dove l'onda sbatte.
                    float via = scoglio ? .15 + h.x * h.x * 1.3 : 1 + h.x * 6; p = r.xy + fuori * via + lungo * (h.y - .5) * 1.4; float giro = GiroV(p) + (scoglio ? .17 : via / 7.5), numero = floor(giro), grossa = Grossa(p, numero - 1);
                    float4 g = Caso(float3(k + 300, numero % 977, r.x + r.y)); t = frac(giro) / GIRI_AL_SECONDO - (scoglio ? g.w * g.w * 1.1 : g.w * .1); // sulla roccia parte quando il bianco la tocca, e continua finché l'onda ci si schiaccia contro
                    vita = (scoglio ? 1.7 : .5) * (nebbia ? .75 : 1);
                    if (t < 0 || t > vita || g.x > (scoglio ? .4 : .15) + grossa * .75) return o;
                    float forza = scoglio ? .6 + .5 * grossa : .35 + .65 * grossa; alto = .1; su = scoglio ? (2.6 + 5.2 * g.y * g.y + 1.2 * g.z) * forza : (.8 + 1.7 * g.y) * forza; if (nebbia) { su *= .8; cade = 7; }
                    va = fuori * (scoglio ? .3 + g.z * 1.5 : -1.1 - g.z * .5) + lungo * (h.z - .5) * 1.6; p += va * t;
                    if (scoglio) { // ogni goccia lascia la colonna in un punto della sua metà alta e prosegue con la spinta che l'acqua aveva lì
                        Getto c = Colonna(r); if (!c.vivo) return o; float4 e = Caso(float3(k + 700, numero % 977, r.x * 3 + r.y)); float u = (e.x * 2 - 1) * .95, spinta = Spinta(c, u), dura = 2 * spinta / PESO, stacca = dura * (.15 + .7 * e.y), parte = nebbia ? .5 + .4 * e.z : .5 + .5 * sqrt(e.z);
                        t = c.t - stacca; vita = nebbia ? .8 : 1.5; if (t < 0 || t > vita) return o;
                        alto = Alta(spinta, stacca) * parte; su = (spinta - PESO * stacca) * parte + (nebbia ? .3 * g.y : .4 + 1.6 * g.y * g.y); cade = nebbia ? 7 : 9; va = c.fuori * (c.apre * parte * parte + .2 + g.z * .8) + c.lungo * (u * .7 + (h.z - .5) * .9);
                        p = c.p + c.lungo * u * c.larga * min(1, .55 + stacca * .9) * (1 + .3 * parte) + c.fuori * Sporge(c, u, parte, stacca / dura, stacca) + va * t; forza = c.forza;
                    }
                    grande = nebbia ? lerp(scoglio ? .16 : .22, scoglio ? .55 : .42, t / vita) * forza : (.01 + .015 * h.w * h.w * h.w) * (scoglio ? 1 : .9); fitto = scoglio ? nebbia ? .62 : .95 : .8;
                    // Una nave tra le onde: l'acqua le sbatte sulla fiancata e schizza su, ma dentro non entra mai.
                    for (int s = 0; s < _QuanteFerme; s++) {
                        float4 d = _Ferma[s]; float2 f = _FermaScafo[s].xy, da = p - d.xy; float si = sin(d.z), co = cos(d.z); float2 q = float2(dot(da, float2(co, -si)), dot(da, float2(si, co)));
                        if (abs(q.x) > f.y + 2 || abs(q.y) > f.x * .5 + 2) continue; tira = .05;
                        float fianco = Fianco(q.y, f.x, f.y) + .15 + (nebbia ? grande * 1.3 : 0); if (abs(q.y) > f.x * .5 + .3 || abs(q.x) > fianco) continue;
                        q.x = (q.x < 0 ? -1 : 1) * (fianco + frac(abs(q.x) * 7.3) * .3); p = d.xy + float2(si, co) * q.y + float2(co, -si) * q.x; su *= lerp(1.15, 1.6, saturate((f.y - .8) / 1.6));
                    }
                }
                if (!nebbia) { float vicino = max(1, -TransformWorldToView(float3(-p.x, .5, p.y)).z) * .0008; fitto *= lerp(1, .6, saturate(grande / vicino - 1)); grande = min(grande, vicino); } // vicino alla telecamera le gocce restano gocce, non coriandoli
                float y = alto + su * t - .5 * cade * t * t; if (y < 0 && !nebbia) return o;
                float eta = t / vita; float3 ws = float3(-p.x, max(y, .1), p.y), vs = TransformWorldToView(ws); float4 centro = TransformWorldToHClip(ws); float2 q = a;
                { float2 dir = mul((float3x3)UNITY_MATRIX_V, float3(-va.x, su - cade * t, va.y)).xy; float l = length(dir); dir = l > .01 ? dir / l : float2(0, 1); q = float2(-dir.y, dir.x) * a.x + dir * a.y * (nebbia ? 1.45 : 1 + min(l * .14, 2.4)); }
                vs += float3(q * grande, nebbia ? grande * tira : .04); o.cs = mul(UNITY_MATRIX_P, float4(vs, 1)); o.qui = float3(a, mul(UNITY_MATRIX_I_V, float4(vs, 1)).y); o.k = float3(eta, frac(k * .618 + n * .37), nebbia);
                o.c = half4(Vela(half3(1.35, 1.48, 1.48) * LuceQui(ws, centro), ws), fitto * (1 - Foschia(p) * .9)); return o;
            }
            half4 Colore(V i) : SV_Target {
                float r = length(i.qui.xy), eta = i.k.x;
                if (i.k.z > .5) { // un ventaglio: tante gocce fitte al centro e rade ai bordi, tenute insieme da un velo che si apre
                    half bordo = saturate(1 - r), a = bordo * bordo * .62 * (1 - eta);
                    [unroll] for (int s = 0; s < 3; s++) {
                        float gira = (frac(i.k.y * 7.7 + s * .37) - .5) * 1.1; float2 q = mul(float2x2(cos(gira), -sin(gira), sin(gira), cos(gira)), i.qui.xy) * float2(1, .62) * (6 + s * 6) + i.k.y * float2(173, 91) + s * 3.7; q.x += frac(sin(floor(q.y) * 12.99) * 437.5); float4 h = Caso(float3(floor(q), s + floor(i.k.y * 64)));
                        half raggio = (.12 + .34 * h.z * h.z) * smoothstep(h.w * .75, h.w * .75 + .25, bordo * (1.5 - eta * .7)); a = max(a, smoothstep(raggio, raggio * .45, length(frac(q) - .22 - .56 * h.xy)) * step(.02, raggio) * (1 - .15 * s));
                    }
                    a *= smoothstep(0, .06, eta) * (1 - eta * eta * eta) * smoothstep(0, .35, i.qui.z) * i.c.a; return half4(i.c.rgb * a, a);
                }
                half a = (1 - smoothstep(.6, 1, r)) * i.c.a * min(1, (1 - eta) * 4); return half4(i.c.rgb * (.8 + .4 * i.qui.y) * a, a);
            }
            ENDHLSL
        }
    }
}
