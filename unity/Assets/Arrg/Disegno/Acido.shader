// Palle d'acido: un grumo denso e irregolare che ribolle e cambia forma, con vene scure, bolle e il bordo che brilla.
Shader "Arrg/Acido" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+45" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend SrcAlpha OneMinusSrcAlpha
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Comune.hlsl"
            struct A { float3 p : POSITION; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct V { float4 cs : SV_POSITION; float3 qui : TEXCOORD0; float3 n : TEXCOORD1; };
            float Caso3(float3 p) { p = frac(p * .3183099 + .1); p *= 17; return frac(p.x * p.y * p.z * (p.x + p.y + p.z)); }
            float Rumore3(float3 p) {
                float3 c = floor(p), f = p - c; f = f * f * (3 - 2 * f);
                return lerp(lerp(lerp(Caso3(c), Caso3(c + float3(1, 0, 0)), f.x), lerp(Caso3(c + float3(0, 1, 0)), Caso3(c + float3(1, 1, 0)), f.x), f.y),
                    lerp(lerp(Caso3(c + float3(0, 0, 1)), Caso3(c + float3(1, 0, 1)), f.x), lerp(Caso3(c + float3(0, 1, 1)), Caso3(c + 1), f.x), f.y), f.z);
            }
            // Un grumo che cambia forma: gobbe grandi e lente, altre piccole e svelte, e dietro filacci di lunghezza diversa.
            float3 Forma(float3 d, float caso) {
                float t = _Ora, grandi = Rumore3(d * 1.6 + float3(caso, t * 1.1, -t * .8) + 7), piccole = Rumore3(d * 3.6 + float3(-t * 1.9, caso, t * 1.6) + 31);
                float3 p = d * (.52 + .68 * grandi + .3 * piccole * piccole);
                float coda = smoothstep(.1, -1, d.z), filo = Rumore3(float3(d.xy * 3.2 + caso, t * 1.3));
                p.xy *= 1 - coda * .4; p.z -= coda * (.1 + 1.5 * filo * filo); return p;
            }
            V Punta(A i) {
                V o; UNITY_SETUP_INSTANCE_ID(i); float3 d = normalize(i.p), a = normalize(cross(d, abs(d.y) < .9 ? float3(0, 1, 0) : float3(1, 0, 0))), b = cross(d, a);
                float caso = dot(UNITY_MATRIX_M._m03_m13_m23, float3(.13, .21, .17)); float3 p = Forma(d, caso); o.qui = p;
                float3 n = cross(Forma(normalize(d + a * .06), caso) - p, Forma(normalize(d + b * .06), caso) - p); n *= dot(n, d) < 0 ? -1 : 1;
                o.n = mul((float3x3)UNITY_MATRIX_V, TransformObjectToWorldNormal(normalize(n))); o.cs = TransformObjectToHClip(p); return o;
            }
            half4 Colore(V i) : SV_Target {
                float3 n = normalize(i.n); float bordo = 1 - abs(n.z); float3 q = i.qui * 3.2 + float3(0, -_Ora * .8, _Ora * 1.6);
                // Riccioli lenti di liquido più denso, sfumati: le vene nette lo facevano sembrare una foglia.
                float vena = .5 + .25 * sin(q.x * 1.1 + sin(q.y * 1.3 + q.z * .6)) + .25 * sin(q.y * 1.2 + sin(q.z * .9)); half3 c = lerp(half3(.09, .27, .01), half3(.3, .62, .03), smoothstep(.1, .9, vena));
                float bolla = length(frac(i.qui * 3.5 + float3(0, _Ora * .35, 0)) - .5); c = lerp(c, half3(.85, 1, .35), smoothstep(.3, .25, bolla) * smoothstep(.17, .23, bolla));
                c += half3(.62, .95, .12) * pow(saturate(bordo), 3.2) * .9; c += half3(.95, 1, .8) * pow(saturate(dot(n, normalize(float3(-.35, .65, .7)))), 34); return half4(c, lerp(.97, .8, bordo));
            }
            ENDHLSL
        }
    }
}
