// Il segno di un colpo sull'acqua: un anello che si alza e si allarga, e la schiuma che ribolle in mezzo.
Shader "Arrg/Schizzi" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-40" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma multi_compile_instancing
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #include "Schiuma.hlsl"
            UNITY_INSTANCING_BUFFER_START(Copie) UNITY_DEFINE_INSTANCED_PROP(float4, _Dove) UNITY_INSTANCING_BUFFER_END(Copie) // x, z, età 0-1, forza
            struct A { float3 p : POSITION; UNITY_VERTEX_INPUT_INSTANCE_ID };
            struct V { float4 cs : SV_POSITION; float2 mare : TEXCOORD0; float2 qui : TEXCOORD1; nointerpolation float2 k : TEXCOORD2; };
            V Punta(A i) {
                V o; UNITY_SETUP_INSTANCE_ID(i); float4 d = UNITY_ACCESS_INSTANCED_PROP(Copie, _Dove); o.k = d.zw; o.qui = i.p.xz * (3.2 + d.w * 3.4); o.mare = d.xy + o.qui;
                float anello = (length(o.qui) - (.5 + d.z * (4.2 + d.w * 3))) / .55; o.cs = SulMare(o.mare, .06 + exp(-anello * anello) * d.w * .55 * max(0, 1 - d.z * 1.7)); return o;
            }
            half4 Colore(V i) : SV_Target {
                float via = length(i.qui), eta = i.k.x, forza = i.k.y, fronte = .5 + eta * (4.2 + forza * 3), anello = (via - fronte) / (.42 + eta * .9), cresta = exp(-anello * anello), resta = 1 - eta;
                half4 c = Versante(Pendenza(cresta * .55 * forza * resta, i.mare)); float dentro = 1 - smoothstep(fronte * .55, fronte, via), quanta = max(cresta * (1 - eta * 1.9), dentro * (1.05 - eta * 1.15)) * min(1, .6 + forza * .4);
                c = Sopra(c, half4(.15, .5, .53, dentro * resta * .4)); c = Sopra(c, half4(.82, .92, .91, Pizzo(i.mare, max(0, quanta)) * .94));
                c.a *= smoothstep(0, .25, resta) * (1 - smoothstep(.85, 1, via / (3.2 + forza * 3.4))); return half4(Rischiara(c.rgb, i.mare, i.cs), c.a);
            }
            ENDHLSL
        }
    }
}
