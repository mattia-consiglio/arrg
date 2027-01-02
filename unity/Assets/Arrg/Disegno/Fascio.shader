// Il fascio del faro: un cono di luce nell'aria, senza bordi. La punta sta nell'origine, va lungo +Z. Con la camera isometrica lo sguardo ha un verso solo.
Shader "Arrg/Fascio" {
    Properties { [HDR] _Tono("Tono", Color) = (1, .8, .5, 1) }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+50" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcColor ZWrite Off Cull Front
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Comune.hlsl"
            half4 _Tono;
            struct V { float4 cs : SV_POSITION; float3 o : TEXCOORD0; float3 d : TEXCOORD1; };
            V Punta(float3 p : POSITION) { V o; o.o = p; float3 ws = TransformObjectToWorld(p); o.d = TransformWorldToObjectDir(GetWorldSpaceNormalizeViewDir(ws)); o.cs = TransformWorldToHClip(ws); return o; }
            half4 Colore(V i) : SV_Target {
                // Il punto in cui lo sguardo passa più vicino all'asse del cono: più è vicino, più luce attraversa.
                float3 d = normalize(i.d); float a = dot(d.xy, d.xy), t = -dot(i.o.xy, d.xy) / max(a, 1e-6); float3 q = i.o + d * t; float z = max(q.z, .01), r = length(q.xy) / (z * .085 + .3);
                float l = saturate(1 - r * r); l = l * l * l;
                float velo = .75 + .5 * RumoreV(float2(q.z * .5 + _Ora * .6, q.x * 1.3 + _Ora * .4));
                half3 c = _Tono.rgb * (l * saturate(z / 1.5) * velo * (exp(-z / 32) / (1 + z * .06) + .5 * exp(-z / 5)) * saturate((130 - z) / 40)); return half4(c, 0);
            }
            ENDHLSL
        }
    }
}
