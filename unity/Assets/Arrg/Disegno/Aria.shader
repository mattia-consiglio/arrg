// Il cielo e la lontananza per la telecamera libera: un velo su tutto lo schermo che legge quanto è lontano ogni punto.
// Dove non si è mai stati resta la nebbia, come nel gioco.
Shader "Arrg/Aria" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+100" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off ZTest Always Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/DeclareDepthTexture.hlsl"
            #include "Comune.hlsl"
            struct V { float4 cs : SV_POSITION; };
            V Punta(float3 p : POSITION) { V o; o.cs = float4(p.xy * 2, UNITY_NEAR_CLIP_VALUE, 1); return o; }
            float Caso(float3 p) { return frac(sin(dot(p, float3(12.9898, 78.233, 37.719))) * 43758.5453); }
            half3 Orizzonte(float3 giu, Light sole) {
                half3 c = lerp(half3(.50, .66, .78), half3(.022, .034, .066), _Buio);
                // All'alba e al tramonto si scalda dalla parte del sole.
                half basso = saturate(1.2 - 1.35 * sole.color.b / max(.01, sole.color.r)) * (1 - _Buio), verso = pow(saturate(dot(normalize(giu.xz + 1e-4), normalize(sole.direction.xz + 1e-4)) * .5 + .5), 3);
                return lerp(c, half3(1, .5, .22), basso * verso * .75);
            }
            half4 Colore(V i) : SV_Target {
                float2 uv = GetNormalizedScreenSpaceUV(i.cs); float z = LoadSceneDepth(uint2(i.cs.xy));
                float3 io = _WorldSpaceCameraPos, qui = ComputeWorldSpacePosition(uv, z, UNITY_MATRIX_I_VP), giu = normalize(qui - io);
                Light sole = GetMainLight(); half3 bordo = Orizzonte(giu, sole); float lontano = distance(qui, io); bool cielo = false;
                #if UNITY_REVERSED_Z
                cielo = z <= 1e-7;
                #else
                cielo = z >= 1 - 1e-7;
                #endif
                if (cielo && giu.y >= -.002) {
                    half su = saturate(giu.y); half3 c = lerp(bordo, lerp(half3(.075, .235, .54), half3(.004, .007, .022), _Buio), 1 - exp(-su * 3.6));
                    float a = dot(giu, sole.direction); c += sole.color * (smoothstep(.99955, .9998, a) * 2 + pow(saturate(a), 220) * .12) * step(.01, sole.color.g);
                    if (_Buio > .5) { float3 g = giu * 190; float3 casa = floor(g); float s = Caso(casa); c += step(.9965, s) * smoothstep(.45, .1, length(frac(g) - .5)) * (_Buio - .5) * 1.6 * su; }
                    // Nuvole sottili, lontane.
                    float2 q = giu.xz / (su + .16) * float2(4, 6.5) + _Ora * .012; q += Rumore(q * .7) * 1.2; half n = Rumore(q) * .5 + Rumore(q * 2.3 + 7) * .28 + Rumore(q * 5.1 + 3) * .15 + Rumore(q * 11) * .07;
                    c = lerp(c, lerp(half3(.86, .9, .94), half3(.03, .04, .07), _Buio) , smoothstep(.42, .78, n) * .6 * smoothstep(.02, .25, su));
                    return half4(c, 1);
                }
                if (cielo) { lontano = min(lontano, io.y / -giu.y); qui = io + giu * lontano; }
                half velo = 1 - exp(-pow(lontano / 430, 1.7));
                float2 p = NelGioco(qui); half ignoto = smoothstep(.62, .97, Foschia(p));
                half3 banco = ColoreNuvole() * (.85 + .3 * Rumore(p * .06 + _Ora * .1)); banco = lerp(banco, bordo, saturate(lontano / 260));
                half3 col = lerp(bordo * velo, banco, ignoto);
                return half4(col, lerp(velo, 1, ignoto));
            }
            ENDHLSL
        }
    }
}
