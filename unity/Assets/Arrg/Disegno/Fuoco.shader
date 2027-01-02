// Una fiamma: un cartello che guarda chi gioca e sfoglia i quadri di un fuoco (32 a 12 al secondo).
Shader "Arrg/Fuoco" {
    Properties { _Foglio("Foglio", 2D) = "black" {} }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+30" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Comune.hlsl"
            TEXTURE2D(_Foglio); SAMPLER(sampler_Foglio);
            UNITY_INSTANCING_BUFFER_START(Copie) UNITY_DEFINE_INSTANCED_PROP(float4, _Come) UNITY_INSTANCING_BUFFER_END(Copie)
            struct A { float3 p : POSITION; float2 uv : TEXCOORD0; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct V { float4 cs : SV_POSITION; float2 uv : TEXCOORD0; nointerpolation float2 k : TEXCOORD1; };
            V Punta(A i) {
                V o; UNITY_SETUP_INSTANCE_ID(i); float4 come = UNITY_ACCESS_INSTANCED_PROP(Copie, _Come);
                float3 c = TransformObjectToWorld(float3(0, 0, 0)); float2 s = float2(length(TransformObjectToWorldDir(float3(1, 0, 0), false)), length(TransformObjectToWorldDir(float3(0, 1, 0), false)));
                float3 lato = UNITY_MATRIX_V[0].xyz, su = normalize(lerp(float3(0, 1, 0), UNITY_MATRIX_V[1].xyz, .5));
                o.cs = TransformWorldToHClip(c + lato * i.p.x * s.x + su * (i.p.y + .46) * s.y + GetWorldSpaceNormalizeViewDir(c) * (come.y > 1 ? .5 : .2)); o.uv = i.uv; o.k = come.xy; return o;
            }
            half3 Quadro(float2 uv, float f, float riga) { f = fmod(f, 32); return SAMPLE_TEXTURE2D_LOD(_Foglio, sampler_Foglio, (float2(fmod(f, 8), 7 - riga - floor(f / 8)) + clamp(uv, .01, .99)) / 8, 0).rgb; }
            half4 Colore(V i) : SV_Target { float f = _Ora * 12 + i.k.x; half3 c = lerp(Quadro(i.uv, floor(f), i.k.y), Quadro(i.uv, floor(f) + 1, i.k.y), frac(f)); return half4(c * c * lerp(3.5, 6, _Buio), max(c.r, c.g) * .35 * (1 - _Buio)); }
            ENDHLSL
        }
    }
}
