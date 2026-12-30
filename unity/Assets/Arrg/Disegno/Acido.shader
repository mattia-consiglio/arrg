// Palle d'acido: una massa densa che ribolle, con vene scure, bolle e il bordo che brilla.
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
            V Punta(A i) {
                V o; UNITY_SETUP_INSTANCE_ID(i); float3 p = i.p * 2; o.qui = p; float t = _Ora, caso = UNITY_MATRIX_M._m03 * .2;
                p *= 1 + sin(p.x * 5.1 + t * 9 + caso) * sin(p.y * 4.3 - t * 7 + caso) * .06 + sin(p.z * 5 + p.x * 3 - t * 9) * .035;
                float coda = smoothstep(0, -1, p.z); p.xy *= 1 - coda * .3; p.z -= coda * (.35 + .12 * sin(t * 14 + o.qui.x * 6));
                o.n = mul((float3x3)UNITY_MATRIX_V, TransformObjectToWorldNormal(o.qui)); o.cs = TransformObjectToHClip(p); return o;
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
