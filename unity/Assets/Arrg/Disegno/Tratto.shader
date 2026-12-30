// Segni e palle di cannone: un colore solo, tante copie. Con _Luce 1 prende la luce del sole, con 0 resta sempre leggibile.
Shader "Arrg/Tratto" {
    Properties { _Luce("Quanto conta la luce", Range(0, 1)) = 0 [Enum(UnityEngine.Rendering.CompareFunction)] _Prova("Profondità", Float) = 4 }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off ZTest [_Prova] Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
            #include "Comune.hlsl"
            CBUFFER_START(UnityPerMaterial) half _Luce, _Prova; CBUFFER_END
            UNITY_INSTANCING_BUFFER_START(Copie) UNITY_DEFINE_INSTANCED_PROP(float4, _Colore) UNITY_INSTANCING_BUFFER_END(Copie)
            struct A { float3 p : POSITION; float3 n : NORMAL; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct V { float4 cs : SV_POSITION; half3 n : TEXCOORD0; half4 c : COLOR; };
            V Punta(A i) { V o; UNITY_SETUP_INSTANCE_ID(i); o.cs = TransformObjectToHClip(i.p); o.n = TransformObjectToWorldNormal(i.n); o.c = UNITY_ACCESS_INSTANCED_PROP(Copie, _Colore); return o; }
            half4 Colore(V i) : SV_Target {
                Light s = GetMainLight(); half3 l = SampleSH(i.n) + s.color * saturate(dot(normalize(i.n), s.direction));
                return half4(i.c.rgb * lerp(1 - _Buio * .55, l, _Luce), i.c.a);
            }
            ENDHLSL
        }
    }
}
