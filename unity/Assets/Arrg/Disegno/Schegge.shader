// Schegge e tavole che saltano da una nave colpita, girano in aria e restano un poco a galla.
Shader "Arrg/Schegge" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Geometry" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #include "Comune.hlsl"
            struct Scheggia { float3 da; float nato; float3 spinta; float vita; float3 forma; float caso; float4 colore; };
            StructuredBuffer<Scheggia> _Granelli; float _OraGranelli;
            struct V { float4 cs : SV_POSITION; half3 c : COLOR; };
            float3x3 Gira(float3 a, float t) { float s, c; sincos(t, s, c); float o = 1 - c; return float3x3(o * a.x * a.x + c, o * a.x * a.y - a.z * s, o * a.z * a.x + a.y * s, o * a.x * a.y + a.z * s, o * a.y * a.y + c, o * a.y * a.z - a.x * s, o * a.z * a.x - a.y * s, o * a.y * a.z + a.x * s, o * a.z * a.z + c); }
            V Punta(uint v : SV_VertexID, uint n : SV_InstanceID) {
                V o = (V)0; Scheggia g = _Granelli[n]; float t = _OraGranelli - g.nato;
                if (t < 0 || t >= g.vita) { o.cs = float4(2, 2, 2, 1); return o; }
                // Un cubo dai soli numeri dei suoi 36 vertici.
                uint faccia = v / 6, k = v % 6; float2 a = float2(k == 1 || k == 2 || k == 4 ? .5 : -.5, k == 2 || k == 4 || k == 5 ? .5 : -.5); float lato = faccia & 1 ? .5 : -.5; float3 p = float3(a, lato), nn = float3(0, 0, lato * 2);
                if (faccia / 2 == 1) { p = p.zxy; nn = nn.zxy; } else if (faccia / 2 == 2) { p = p.yzx; nn = nn.yzx; }
                // Quando tocca l'acqua smette di volare: il legno galleggia, si adagia e poi affonda.
                float cade = (g.spinta.y + sqrt(g.spinta.y * g.spinta.y + 30 * max(g.da.y, 0))) / 15, aria = min(t, cade), mollo = max(0, t - cade);
                float3 q = g.da + float3(g.spinta.x * aria, g.spinta.y * aria - 7.5 * aria * aria, g.spinta.z * aria); q.xz += g.spinta.xz * .12 * (1 - exp(-mollo * 3));
                if (mollo > 0) q.y += .05 + sin(_OraGranelli * 2.4 + g.caso * 9) * .05 - smoothstep(g.vita - .9, g.vita, t) * .5;
                float w = g.caso * 6.283; float3 asse = normalize(float3(sin(w * 3), cos(w * 5) * .6, cos(w * 2)));
                float3x3 vola = Gira(asse, w + aria * (6 + g.caso * 9)), piatta = Gira(float3(0, 1, 0), w + mollo * .2); float posa = smoothstep(0, .35, mollo);
                p *= g.forma; if (p.x > 0) p.yz *= .45; // un capo è spezzato più sottile
                q += lerp(mul(vola, p), mul(piatta, p), posa); nn = normalize(lerp(mul(vola, nn), mul(piatta, nn), posa));
                Light s = GetMainLight(); o.c = Vela(g.colore.rgb * (SampleSH(nn) + s.color * saturate(dot(nn, s.direction))) * lerp(1, .62, posa), q); o.cs = TransformWorldToHClip(q); return o;
            }
            half4 Colore(V i) : SV_Target { return half4(i.c, 1); }
            ENDHLSL
        }
    }
}
