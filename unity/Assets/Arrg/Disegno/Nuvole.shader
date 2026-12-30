// La nebbia sul mare mai visto. Un solo piano: ogni punto dello schermo attraversa lo spessore delle nuvole a passi, e solo dove ce n'è.
Shader "Arrg/Nuvole" {
    Properties { _Passi("Passi", Float) = 6 }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+100" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off ZTest Always Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Comune.hlsl"
            CBUFFER_START(UnityPerMaterial) float _Passi; CBUFFER_END
            TEXTURE2D(_Banchi); SAMPLER(sampler_Banchi);
            #define CIMA 13.0
            struct V { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; };
            V Punta(float3 p : POSITION) { V o; o.ws = TransformObjectToWorld(p); o.cs = TransformWorldToHClip(o.ws); return o; }
            half4 Colore(V i) : SV_Target {
                float3 giu = -GetWorldSpaceNormalizeViewDir(i.ws); giu /= -giu.y; float2 q = NelGioco(i.ws), scorre = float2(-giu.x, giu.z) * CIMA;
                half f0 = Foschia(q), f1 = Foschia(q + scorre); if (max(f0, f1) < .02) discard;
                half3 col = 0; half resta = 1; int n = (int)_Passi; half velo = 1 - pow(.58, 9.0 / n); half3 su = SampleSH(half3(0, 1, 0)) + GetMainLight().color * .55;
                for (int k = 0; k < n; k++) {
                    half alto = 1 - (k + .5) / n; float2 p = q + scorre * (1 - alto), v = float2(_Ora, _Ora * .55) * (.7 + alto); half foschia = lerp(f0, f1, 1 - alto);
                    half2 b = SAMPLE_TEXTURE2D(_Banchi, sampler_Banchi, (p + v * .55) / 270).rg, w = SAMPLE_TEXTURE2D(_Banchi, sampler_Banchi, (p + (b - .5) * 16 + v * float2(1.1, -.5)) / 88).rg;
                    half cima = smoothstep(.08, .85, foschia) * (.12 + 1.25 * smoothstep(.22, .82, b.r * .62 + w.r * .38)), folta = smoothstep(0, .42, cima - alto) * velo;
                    half chiaro = saturate(b.g * .5 + w.g * .5 + (alto - .35) * .35); col += lerp(half3(.147, .264, .393), half3(.85, .9, .93), smoothstep(.22, .72, chiaro)) * (folta * resta); resta *= 1 - folta;
                }
                // Dove non si è mai stati le nuvole non hanno buchi: sotto non c'è niente da vedere.
                half chiuso = smoothstep(.7, .98, f0); col += half3(.3, .42, .52) * (resta * chiuso); resta *= 1 - chiuso;
                return half4(col * su, 1 - resta);
            }
            ENDHLSL
        }
    }
}
