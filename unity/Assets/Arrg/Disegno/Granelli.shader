// Fumo, fiamme, vampate, gocce, scintille e saette: quadrati rivolti verso chi guarda, mossi tutti dalla scheda grafica.
Shader "Arrg/Granelli" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+40" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #include "Comune.hlsl"
            struct Granello { float3 da; float nato; float3 spinta; float freno; float daGrande, aGrande, vita, sale; float4 colore, verso; float tipo, caso, peso, riserva; };
            StructuredBuffer<Granello> _Granelli; float _OraGranelli; half4 _LuceCielo;
            TEXTURE2D(_Bolle); SAMPLER(sampler_Bolle);
            struct V { float4 cs : SV_POSITION; float2 qui : TEXCOORD0; nointerpolation half4 c : COLOR; nointerpolation float3 k : TEXCOORD1; };

            half3 LuceQui(float3 ws, float4 cs) {
                Light s = GetMainLight(); half3 l = _LuceCielo.rgb + s.color * .4;
            #if defined(_ADDITIONAL_LIGHTS)
                half3 vive = 0; InputData inputData = (InputData)0; inputData.positionWS = ws; float4 sp = ComputeScreenPos(cs); inputData.normalizedScreenSpaceUV = saturate(sp.xy / sp.w); uint quante = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(quante)
                    Light a = GetAdditionalLight(lightIndex, ws, half4(1, 1, 1, 1)); vive += a.color * (a.distanceAttenuation * .5);
                LIGHT_LOOP_END
                l += vive / (1 + max(vive.r, max(vive.g, vive.b))); // un lampo vicinissimo rischiara il fumo, non lo rende una lampada
            #endif
                return l;
            }

            V Punta(uint v : SV_VertexID, uint n : SV_InstanceID) {
                V o = (V)0; Granello g = _Granelli[n]; float t = _OraGranelli - g.nato, eta = t / max(g.vita, .001);
                if (eta < 0 || eta >= 1 || g.vita <= 0) { o.cs = float4(2, 2, 2, 1); return o; }
                float2 a = float2(v == 1 || v == 2 || v == 4 ? 1 : -1, v == 2 || v == 4 || v == 5 ? 1 : -1), q = a;
                o.k = float3(eta, g.tipo, g.caso);
                if (g.tipo > 4.5) { // saetta: un tratto dritto da un nodo all'altro
                    float3 p = g.da + g.spinta * (a.y * .5 + .5), fianco = normalize(cross(g.spinta, GetWorldSpaceNormalizeViewDir(p)) + 1e-5);
                    o.cs = TransformWorldToHClip(p + fianco * a.x * g.daGrande); o.qui = float2(a.x, 0); o.c = half4(g.colore.rgb, g.colore.a); return o;
                }
                // L'aria frena la spinta, poi il fumo sale e se ne va con il vento.
                float f = max(g.freno, .01), corsa = (1 - exp(-f * t)) / f; float3 p = g.da + g.spinta * corsa, va = g.spinta * exp(-f * t);
                p.y += g.sale * t; float cade = g.freno < .05 ? .5 * t * t : (t - corsa) / f; p.y -= g.peso * cade; va.y -= g.peso * (g.freno < .05 ? t : corsa);
                bool fumo = g.tipo < .5, fiamma = g.tipo > .5 && g.tipo < 1.5, piccolo = g.tipo > 2.5;
                if (fumo) p.xz += float2(-.86, .5) * (.64 * t * smoothstep(0, 1, t));
                float grande = lerp(g.daGrande, g.aGrande, fumo ? 1 - (1 - eta) * (1 - eta) : eta);
                float3 vs = TransformWorldToView(p);
                if (fiamma) q = float2(q.x, q.y * 1.7 + .8);
                else if (piccolo) { // gocce e scintille si allungano nel verso in cui corrono
                    float2 d = mul((float3x3)UNITY_MATRIX_V, va).xy; float lungo = length(d); d = lungo > .01 ? d / lungo : float2(0, 1);
                    float tira = 1 + min(lungo * (g.tipo > 3.5 ? .16 : .07), 3); q = float2(-d.y, d.x) * a.x + d * a.y * tira;
                    if (g.tipo < 3.5 && p.y < -.1) grande = 0;
                } else { float w = g.caso * 6.283 + (g.caso - .5) * t * .7, s, c; sincos(w, s, c); q = float2(c * q.x - s * q.y, s * q.x + c * q.y); }
                o.qui = fumo ? q : a;
                // Spostato verso chi guarda di quanto è grande: così il mare non lo taglia a metà.
                vs += float3(q * grande, piccolo ? .1 : grande); o.cs = mul(UNITY_MATRIX_P, float4(vs, 1));
                half3 colore = piccolo ? lerp(g.colore.rgb, g.verso.rgb, eta) : g.colore.rgb;
                if (fumo || g.tipo > 2.5 && g.tipo < 3.5) { float4 centro = TransformWorldToHClip(p); colore = Vela(colore * LuceQui(p, centro), p); }
                o.c = half4(colore, g.colore.a * (1 - Foschia(NelGioco(p)) * .9)); return o;
            }

            half4 Colore(V i) : SV_Target {
                float eta = i.k.x, caso = i.k.z, r = length(i.qui); float2 via = float2(caso * 7.3, caso * 3.1);
                if (i.k.y < .5) { // fumo: una palla di riccioli illuminata dall'alto, che invecchiando si sfilaccia
                    float2 p = i.qui * .13 + via; float grosso = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p + float2(0, -eta * .05)).b, fine = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, p * 2.7 - float2(0, eta * .09)).b;
                    float corpo = 1 - r * r + (grosso * .62 + fine * .38 - .5) * 1.5, a = smoothstep(.1 + eta * .55, .62 + eta * .55, corpo) * i.c.a;
                    a *= smoothstep(0, .05, eta) * (1 - eta * eta) * (1 - smoothstep(.86, 1, r));
                    float3 n = normalize(float3(i.qui + (float2(fine, grosso) - .5) * 1.7, sqrt(max(.05, 1 - r * r)))); float luce = dot(n, normalize(float3(-.3, .82, .42)));
                    return half4(i.c.rgb * (lerp(.36, 1.04, smoothstep(-.55, .85, luce)) * (.86 + fine * .28)) * a, a);
                }
                if (i.k.y < 1.5) { // fiamma: larga in basso, la punta si strappa e sale
                    float h = i.qui.y * .5 + .5, lecca = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, float2(i.qui.x * .12, h * .16 - _OraGranelli * .42) + via).b - .5, fine = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, float2(i.qui.x * .3, h * .34 - _OraGranelli * .75) + via.yx).b - .5;
                    float x = i.qui.x + (lecca * 1.5 + fine * .6) * h, largo = .62 * smoothstep(0, .16, h) * pow(max(0, 1 - h), .62), caldo = 1 - abs(x) / max(largo, .001) + fine * .7 - eta * .5;
                    float a = smoothstep(0, .38, caldo) * smoothstep(0, .12, eta) * (1 - smoothstep(.55, 1, eta)); caldo *= 1.15 - h * .75;
                    half3 c = lerp(half3(.72, .09, .01), half3(1, .36, .04), smoothstep(.05, .45, caldo)); c = lerp(c, half3(1, .82, .38), smoothstep(.42, .95, caldo));
                    return half4(c * a * 2.6, a * .55) * i.c.a;
                }
                if (i.k.y < 2.5) { // vampata: un nucleo bianco e raggi irregolari
                    float raggi = SAMPLE_TEXTURE2D_LOD(_Bolle, sampler_Bolle, float2(atan2(i.qui.y, i.qui.x) * .32, caso), 0).b, l = max(0, 1 - r / (.35 + raggi * .75)); l *= l * (1 - eta);
                    return half4(lerp(i.c.rgb, half3(4, 3.8, 3.2), l) * l * 1.6, l * .3) * i.c.a;
                }
                if (i.k.y < 3.5) { // goccia: tonda, chiara in alto
                    float a = (1 - smoothstep(.7, 1, r)) * i.c.a * min(1, (1 - eta) * 3); return half4(i.c.rgb * (.75 + .45 * i.qui.y) * a, a);
                }
                if (i.k.y < 4.5) { float a = saturate(1 - r); return half4(i.c.rgb * (a * a * min(1, (1 - eta) * 2.2)), 0); }
                float d = abs(i.qui.x); return half4((half3(5, 8, 9) * smoothstep(.22, .05, d) + i.c.rgb * pow(saturate(1 - d), 3)) * i.c.a * (1 - eta), 0);
            }
            ENDHLSL
        }
    }
}
