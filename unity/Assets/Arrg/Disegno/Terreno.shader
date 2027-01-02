Shader "Arrg/Terreno" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "RenderType" = "Opaque" "Queue" = "Geometry+5" }
        HLSLINCLUDE
        #pragma target 4.5
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Shadows.hlsl"
        #include "Riva.hlsl"
        // pesi: r = sabbia, g = terra, b = roccia, a = luce già calcolata. prato: il colore dell'erba in quel punto
        struct A { float3 p : POSITION; float3 n : NORMAL; half4 pesi : COLOR; half4 prato : TEXCOORD0; };
        struct V { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; half3 n : TEXCOORD1; half4 pesi : COLOR; half4 prato : TEXCOORD2; };
        V Punta(A i) { V o; o.ws = TransformObjectToWorld(i.p); o.n = i.n; o.pesi = i.pesi; o.prato = i.prato; o.cs = TransformWorldToHClip(o.ws); return o; }
        ENDHLSL
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" }
            HLSLPROGRAM
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _SHADOWS_SOFT _SHADOWS_SOFT_LOW _SHADOWS_SOFT_MEDIUM _SHADOWS_SOFT_HIGH
            #pragma multi_compile_fragment _ _SCREEN_SPACE_OCCLUSION
            #pragma multi_compile_fragment _ _LUCIDO
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _MARE_RICCO
            void Strato(int quale, float2 uv, half q, half3 tinta, inout half3 col, inout half3 nn) {
                float2 gx = ddx(uv), gy = ddy(uv);
                UNITY_BRANCH if (q > .01) {
                    col += SAMPLE_TEXTURE2D_ARRAY_GRAD(_Tinte, sampler_Tinte, uv, quale, gx, gy).rgb * 2 * tinta * q;
                    nn += UnpackNormal(SAMPLE_TEXTURE2D_ARRAY_GRAD(_Normali, sampler_Normali, uv, quale, gx, gy)) * q;
                }
            }
            half4 Colore(V i) : SV_Target {
                half3 w = saturate(i.pesi.rgb); half roccia = w.b, terra = w.g * (1 - roccia), sabbia = w.r * (1 - roccia) * (1 - w.g), prato = saturate(1 - roccia - terra - sabbia);
                float2 m = i.ws.xz; half largo = lerp(.72, 1.28, Rumore(m / 9) * .6 + Rumore(m / 2.7) * .4);
                half3 col = 0, nn = 0;
                Strato(24, m / 1.6, prato, i.prato.rgb * largo, col, nn);
                Strato(23, m / 3.2, sabbia, half3(.79, .61, .32), col, nn);
                // le pareti ripide si guardano di fianco, altrimenti la roccia si stira
                float2 fianco = abs(i.n.x) > abs(i.n.z) ? i.ws.zy : i.ws.xy; Strato(17, i.n.y > .6 ? m / 3.2 : fianco / 3.2, roccia, half3(.23, .21, .18), col, nn);
                Strato(22, m / 2.2, terra, half3(.32, .20, .095) * largo, col, nn);
                SurfaceData s = (SurfaceData)0; s.alpha = 1; s.smoothness = .12; s.occlusion = 1; s.albedo = col * i.pesi.a;
                half bagnato = saturate(1 - (i.ws.y - .05) / .4); half velo = 0, lucido = 0, basso = 0; half4 bianca = 0;
            #if defined(_MARE_RICCO)
                UNITY_BRANCH if (roccia > .01 && i.ws.y < 3.4) {
                    half2 colpo = Schiaffo(i.ws, fianco.x) * roccia; bagnato = max(bagnato, colpo.x); lucido = colpo.y * .28;
                }
                UNITY_BRANCH if (i.ws.y < 1.3) {
                    // L'onda che si stende sulla spiaggia: quanto è alta la sabbia dice quanto manca all'acqua per arrivarci.
                    float2 p = NelGioco(i.ws); float su = (max(0, i.ws.y) + i.prato.a * 1.3 /* il dosso da scavalcare, per le conche riparate */) / .24 + (Rumore(p * .9) - .5) * .9 + (Rumore(p * 3.1) - .5) * .25, giro = Giro(p), onda = floor(giro), f = giro - onda, fin = Arriva(p, onda), acqua = max(fin * Stesa(f), .64), dentro = acqua - su;
                    // La sabbia ricorda le ultime onde: chi è stata coperta da meno è più scura, e si riasciuga a chiazze.
                    half umido = max(bagnato * roccia, smoothstep(.55, .1, i.ws.y + i.prato.a * 1.3 - .02)); float lenta = lerp(2.4, 1, saturate(su / 3.4)) + .9 * Rumore(p * .8);
                    for (int k = 0; k < 5; k++) { float r = Arriva(p, onda - k), eta = k + f - Lascia(su / r); if (k == 0 && f < SALE) eta = dentro > 0 ? 0 : 9; if (eta > -.05) { half preso = smoothstep(-.1, .55, r - su + (Rumore(p * 2.3) - .5) * .5); umido = max(umido, (1 - roccia) * preso * (1 - smoothstep(.05, 1, eta / lenta))); lucido = max(lucido, (1 - roccia) * preso * (1 - smoothstep(0, .5, eta))); } }
                    velo = smoothstep(0, .12, dentro) * (1 - roccia); bagnato = max(umido, velo); basso = velo * exp(-su * 1.1); lucido = max(lucido, velo * .6);
                    // Il bordo bianco che avanza, la schiuma che lo segue e quella che resta sulla sabbia quando l'acqua torna indietro.
                    float orlo = smoothstep(-.05, .08, dentro) * smoothstep(.55, .1, dentro) * (1 - smoothstep(.3, .85, f)), resto = smoothstep(0, .25, fin - su) * smoothstep(1.5, .1, fin - su) * step(SALE, f) * (1 - smoothstep(.25, .95, f)) * .55;
                    bianca = Bianco(p, max(orlo * 1.05, max(velo * Coperta(f), resto))); bianca.a *= 1 - roccia;
                }
            #endif
                s.albedo *= lerp(1, .5, bagnato); s.smoothness = lerp(.12, .7, bagnato);
            #if defined(_MARE_RICCO)
                s.albedo *= lerp(1, .82, lucido); s.smoothness = lerp(.12 + .25 * bagnato, .86, lucido);
            #endif
                s.albedo = lerp(s.albedo, half3(.17, .52, .5), velo * .45); s.albedo = lerp(s.albedo, ACQUA_BASSA, basso); s.albedo = lerp(s.albedo, bianca.rgb, bianca.a); s.smoothness *= 1 - bianca.a * .8;
                half3 n = normalize(i.n), t = normalize(half3(1, 0, 0) - n * n.x), b = cross(t, n); half3 nw = normalize((nn.x * t + nn.y * b) * (1 - max(velo, lucido) * .8) + max(nn.z, .2) * n);
                s.albedo = saturate(s.albedo); s.normalTS = half3(0, 0, 1);
                InputData d = Punto(i.ws, i.cs, nw);
            #if defined(_MARE_RICCO) // la sabbia bagnata specchia un poco di cielo, anche sul telefono
                s.emission = SampleSH(half3(0, 1, 0)) * ((.02 * bagnato + (.1 + .5 * pow(1 - saturate(dot(nw, d.viewDirectionWS)), 4)) * lucido) * (1 - bianca.a) * (1 - basso));
            #endif
                return half4(Vela(Illumina(d, s), i.ws), 1);
            }
            ENDHLSL
        }
        Pass {
            Name "ShadowCaster" Tags { "LightMode" = "ShadowCaster" } ZWrite On ColorMask 0
            HLSLPROGRAM
            #pragma vertex Ombra
            #pragma fragment Buio
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            V Ombra(A i) { V o = Punta(i); o.cs = PostoOmbra(o.ws, o.n); return o; }
            half4 Buio(V i) : SV_Target { return 0; }
            ENDHLSL
        }
        Pass {
            Name "DepthOnly" Tags { "LightMode" = "DepthOnly" } ColorMask R
            HLSLPROGRAM
            #pragma vertex Punta
            #pragma fragment Fondo
            half4 Fondo(V i) : SV_Target { return i.cs.z; }
            ENDHLSL
        }
        Pass {
            Name "DepthNormals" Tags { "LightMode" = "DepthNormals" }
            HLSLPROGRAM
            #pragma vertex Punta
            #pragma fragment Verso
            half4 Verso(V i) : SV_Target { return half4(normalize(i.n), 0); }
            ENDHLSL
        }
    }
}
