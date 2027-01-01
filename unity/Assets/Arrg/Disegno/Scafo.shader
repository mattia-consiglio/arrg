// L'acqua spostata da una nave: si gonfia a prua, si apre lungo i fianchi, fa un cavo a metà scafo e un dosso a poppa.
Shader "Arrg/Scafo" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-50" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _MARE_RICCO
            #include "Schiuma.hlsl"
            #define ORLO 4.2
            UNITY_INSTANCING_BUFFER_START(Copie)
                UNITY_DEFINE_INSTANCED_PROP(float4, _Dove)   // x, z, rotta, quanto si vede
                UNITY_DEFINE_INSTANCED_PROP(float4, _Scafo)  // lunghezza, mezza larghezza, velocità 0-1, sfasamento (sotto zero: un animale)
                UNITY_DEFINE_INSTANCED_PROP(float4, _Costa)  // verso del largo, quanto dista la riva, 1 se le onde della costa la toccano
            UNITY_INSTANCING_BUFFER_END(Copie)
            struct A { float3 p : POSITION; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct V { float4 cs : SV_POSITION; float2 mare : TEXCOORD0; float2 qui : TEXCOORD1; nointerpolation float4 dove : TEXCOORD2; nointerpolation float4 scafo : TEXCOORD3; nointerpolation float4 costa : TEXCOORD4; };
            /// Distanza dal bordo dello scafo. Dentro è negativa.
            float Bordo(float2 p, float lungo, float largo, float fase) {
                if (fase < 0) { float2 semi = float2(largo, lungo * .5), q = p / semi; float r = max(length(q), 1e-3); return r * (r - 1) / max(length(q / semi), 1e-3); } // un animale: un ovale, senza prua né poppa
                float t = p.y / lungo + .5, k = saturate(t), prua = k > .5 ? pow(max(0, 1 - pow(max(0, (k - .5) / .5), 2.1)), .72) : 1, lato = abs(p.x) - largo * .88 * prua * lerp(.72, 1, smoothstep(0, .2, k)), fine = max(-t, t - 1) * lungo;
                return fine > 0 ? length(float2(max(0, lato), fine)) : lato;
            }
            float Cresta(float s, float v) { return .12 + max(0, s) * (.34 - v * .1); }
            float CrestaAlta(float s, float lungo, float largo, float v) { return v * v * (.42 + largo * .2) * exp(-max(0, s) / (lungo * .42)) * smoothstep(-.9, .5, s); }
            float Acqua(float2 p, float d, float lungo, float largo, float v, float t) {
                float via = max(0, d), s = lungo * .5 - p.y, w = .34 + max(0, s) * .045, off = (via - Cresta(s, v)) / w, alto = CrestaAlta(s, lungo, largo, v) * exp(-off * off * (off > 0 ? 1.5 : .8));
                float mezzo = (p.y + lungo * .05) / (lungo * .35); alto -= v * .22 * exp(-mezzo * mezzo) * exp(-via * .9);
                float2 poppa = float2(p.x / (largo * .9 + .3), p.y + lungo * .5 + .9 + v * .9); alto += v * (.2 + largo * .1) * exp(-dot(poppa, poppa));
                alto += (.055 - v * .03) * sin(via * 3.6 - t * 2.4 + sin(p.y * .7 + t * .6)) * exp(-via * .75); return alto * (1 - smoothstep(ORLO - 1.6, ORLO, via));
            }
            V Punta(A i) {
                V o; UNITY_SETUP_INSTANCE_ID(i); o.dove = UNITY_ACCESS_INSTANCED_PROP(Copie, _Dove); o.scafo = UNITY_ACCESS_INSTANCED_PROP(Copie, _Scafo); o.costa = UNITY_ACCESS_INSTANCED_PROP(Copie, _Costa);
                o.qui = float2(i.p.x * (o.scafo.y + ORLO), i.p.z * (o.scafo.x * .5 + ORLO)); float s = sin(o.dove.z), c = cos(o.dove.z); o.mare = o.dove.xy + float2(s, c) * o.qui.y + float2(c, -s) * o.qui.x;
                float d = Bordo(o.qui, o.scafo.x, o.scafo.y, o.scafo.w), alto = d > -.3 ? Acqua(o.qui, d, o.scafo.x, o.scafo.y, o.scafo.z, _Ora + o.scafo.w) : 0; o.cs = SulMare(o.mare, .05 + max(0, alto) * o.dove.w); return o;
            }
            half4 Colore(V i) : SV_Target {
                float lungo = i.scafo.x, largo = i.scafo.y, v = i.scafo.z, t = _Ora + i.scafo.w; float2 mosso = float2(Rumore(i.mare * 1.7 + t * .7), Rumore(i.mare * 1.7 + 9 - t * .6)) - .5, p = i.qui + mosso * (.18 + v * .35);
                float d = Bordo(p, lungo, largo, i.scafo.w); bool vivo = i.scafo.w < 0; if (vivo) d += (Rumore(i.mare * .5 + t * .22) - .5) * 2.4 + (Rumore(i.mare * 1.5 - t * .3) - .5) * .9; float via = max(0, d), s = lungo * .5 - p.y, alto = Acqua(p, d, lungo, largo, v, t) + mosso.x * .1 * v * exp(-via * .8);
                half4 c = half4(.006, .055, .11, .6 * exp(-via * 1.3)); // acqua scura a contatto con lo scafo
                c = Sopra(c, half4(.02, .3, .35, clamp(alto * .9, 0, .6))); c = Sopra(c, Versante(Pendenza(alto, i.mare)));
                float off = (via - Cresta(s, v)) / (.3 + max(0, s) * .05), cresta = smoothstep(.05, .45, CrestaAlta(s, lungo, largo, v)) * exp(-off * off * 1.3) * smoothstep(-.4, .3, s) * (1 - smoothstep(lungo * .45, lungo, s) * .6);
                float dentro = step(via, Cresta(s, v)) * smoothstep(0, 1, s) * v * .45, lambe = (.62 + .12 * sin(t * 1.7 + p.y * .9)) * exp(-via * (4.2 - v * 1.6)) + v * .3 * exp(-via * 1.9);
                float2 poppa = float2(p.x / (largo * .95 + .2), (p.y + lungo * .5 + .9) / 1.9); float bolle = v * 1.05 * exp(-dot(poppa, poppa) * 1.1) * step(p.y, -lungo * .5 + .6), quanta = max(max(cresta * 1.05, dentro), max(lambe, bolle));
            #if defined(_MARE_RICCO) // lontano dallo scafo la schiuma si sfilaccia e finisce prima del foglio su cui è disegnata
                float strappo = (Rumore(i.mare * .9) - .5) * 1.6 + (Rumore(i.mare * 2.9) - .5) * .8, sfuma = 1 - smoothstep(.6, 3, via + strappo);
                dentro = v * .45 * smoothstep(0, 1, s) * smoothstep(.15, -.5, via - Cresta(s, v) + strappo * .3); bolle = v * 1.05 * exp(-dot(poppa, poppa) * 1.1) * smoothstep(.9, -.3, p.y + lungo * .5);
                quanta = max(max(cresta * 1.05, dentro), max(lambe, bolle)) * sfuma;
                if (i.costa.w > .5) { // vicino a riva ogni onda che passa sbatte sullo scafo, ci ribolle contro e scivola via
                    float riva = i.costa.z + dot(i.mare - i.dove.xy, i.costa.xy), giro = riva / 7.5 + Giro(i.mare), dietro = frac(giro), urto = saturate(smoothstep(.84, .97, dietro) + exp(-dietro * 3.5));
                    urto *= smoothstep(15, 7, riva) * smoothstep(-1, 1, riva) * (.55 + .45 * Grossa(i.mare, floor(giro + .25) - 1)); quanta = max(quanta, urto * 1.15 * smoothstep(2.1, .2, via + strappo * .8));
                }
            #endif
                c = Sopra(c, half4(.15, .5, .53, clamp(quanta * .55 - .05, 0, .5))); 
            #if defined(_MARE_RICCO) // l'onda di prua si rovescia in fuori, e lungo i fianchi scorre una schiuma stirata dalla corsa
                float rotola = v * v * exp(-max(0, s) / (lungo * .3)) * smoothstep(-.5, .2, s) * smoothstep(.95, .1, abs(via - Cresta(s, v)) / (.45 + largo * .12)), scorre = v * .5 * exp(-via * 1.4) * smoothstep(0, lungo * .3, s) * (.6 + .8 * Rumore(float2(p.x * 2.2, p.y * .45 + t * v * 2.4)));
                half4 bianca = Bianco(i.mare, max(quanta * 1.05, max(rotola * 1.25, scorre * sfuma))); c = Sopra(c, half4(bianca.rgb * (.88 + .3 * clamp(alto, 0, .7)), bianca.a * .95));
            #else
                c = Sopra(c, half4(half3(.8, .91, .9) * (.84 + .3 * clamp(alto, 0, .7)), Pizzo(i.mare, quanta) * .94));
            #endif
                float forma = vivo ? smoothstep(-2.6, -.1, d) * (.55 + .45 * Rumore(i.mare * .8 + t * .15)) : smoothstep(-.55, -.25, d); // attorno a un animale l'acqua ribolle a chiazze, senza un bordo netto
                float2 orlo = abs(i.qui) / float2(largo + ORLO, lungo * .5 + ORLO); forma *= 1 - smoothstep(.86, 1, max(orlo.x, orlo.y));
                return half4(Rischiara(c.rgb, i.mare, i.cs), c.a * i.dove.w * forma);
            }
            ENDHLSL
        }
    }
}
