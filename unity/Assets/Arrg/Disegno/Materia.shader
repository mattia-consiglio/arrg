Shader "Arrg/Materia" {
    Properties {
        [HDR] _Luce("Luce", Color) = (0, 0, 0, 0)
        [Enum(UnityEngine.Rendering.CullMode)] _Lati("Lati", Float) = 2
        _Copre("Bordi morbidi delle foglie", Float) = 0
        [HideInInspector] _DaMescola("", Float) = 1
        [HideInInspector] _AMescola("", Float) = 0
        [HideInInspector] _Scrive("", Float) = 1
        [NoScaleOffset] _Pose("Pose", 2D) = "black" {}
        [NoScaleOffset] _Versi("Versi", 2D) = "black" {}
        [NoScaleOffset] _Persona("Persona", 2D) = "black" {}
        [NoScaleOffset] _CottaColore("Colore cotto", 2D) = "grey" {}
        [NoScaleOffset] _CottaRilievo("Rilievo cotto", 2D) = "bump" {}
        [NoScaleOffset] _CottaOrm("Finitura cotta", 2D) = "white" {}
        _Righe("Righe", Float) = 1
    }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "RenderType" = "Opaque" "Queue" = "Geometry" }
        HLSLINCLUDE
        #pragma target 4.5
        #pragma multi_compile_instancing
        #pragma shader_feature_local _ _FOGLIA _ACCESO _VELO _PERSONA _COTTA _COTTAVELO
        #pragma multi_compile_local _ _POSE
        #pragma multi_compile_local _ _PADRONE
        #pragma multi_compile_local _ _LONTANO
        #include "Materia.hlsl"
        ENDHLSL
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" }
            Cull [_Lati] AlphaToMask [_Copre] Blend [_DaMescola] [_AMescola] ZWrite [_Scrive]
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
            half4 Colore(V i, bool davanti : SV_IsFrontFace) : SV_Target {
            #if defined(_ACCESO)
                return half4(Vela(_Luce.rgb, i.ws), 1);
            #endif
            #if defined(_PERSONA)
                { // chi abita le isole: vestiti e pelle in un'immagine sola, e il ferro rovente o la lanterna che ha con sé
                    SurfaceData s = (SurfaceData)0; s.alpha = 1; s.occlusion = 1; s.smoothness = .18; s.normalTS = half3(0, 0, 1);
                    half3 tinta = SAMPLE_TEXTURE2D_ARRAY_BIAS(_PersonaColore, sampler_PersonaColore, i.uv.xy, i.k.x, GRANA).rgb;
                    s.albedo = saturate(tinta * 1.45); s.emission = i.c.r > .7 ? tinta * i.c.r * 3.2 : half3(2.6, 1.45, .55) * saturate(i.c.r * 2.4) * smoothstep(.3, .75, _Buio);
                    half3 nw = normalize(i.n); if (!davanti) nw = -nw;
                    #if !defined(_LONTANO)
                    nw = Rilievo(i.ws, i.uv.xy, nw, UnpackNormal(SAMPLE_TEXTURE2D_ARRAY(_PersonaRilievo, sampler_PersonaRilievo, i.uv.xy, i.k.x)));
                    #endif
                    return half4(Vela(Illumina(Punto(i.ws, i.cs, nw), s), i.ws), 1);
                }
            #endif
            #if defined(_COTTA) || defined(_COTTAVELO)
                { // un mostro con le sue immagini: colore, rilievo e finitura sono già lì, restano i riflessi e la trasparenza
                    if (i.k.y > 5.5) { // l'occhio e l'esca splendono da soli: più pieni di fronte, più scuri sull'orlo
                        half dritto = saturate(dot(normalize(i.n), normalize(GetWorldSpaceViewDir(i.ws)))); return half4(Vela(i.c.rgb * (.35 + .65 * dritto) * lerp(1.1, 1.9, _Buio), i.ws), 1);
                    }
                    SurfaceData s = (SurfaceData)0; s.normalTS = half3(0, 0, 1);
                    half4 tinta = SAMPLE_TEXTURE2D_BIAS(_CottaColore, sampler_CottaColore, i.uv.xy, GRANA), orm = SAMPLE_TEXTURE2D_BIAS(_CottaOrm, sampler_CottaColore, i.uv.xy, GRANA);
                    s.albedo = tinta.rgb; s.occlusion = orm.r; s.smoothness = 1 - orm.g; s.alpha = 1;
                    half3 nw = normalize(i.n); if (!davanti) nw = -nw;
                    #if !defined(_LONTANO)
                    nw = Rilievo(i.ws, i.uv.xy, nw, UnpackNormal(SAMPLE_TEXTURE2D(_CottaRilievo, sampler_CottaColore, i.uv.xy)));
                    #endif
                    InputData d = Punto(i.ws, i.cs, nw); Light sole = SoleVicino(d.shadowCoord, i.ws);
                    s.emission = s.albedo * sole.color * saturate(dot(-nw, sole.direction)) * orm.b * .65 * sole.shadowAttenuation + tinta.rgb * orm.a * 2; // la luce che lo attraversa, e quella che manda
                    half lume = -1 - i.uv.z; // la medusa di notte brilla dalle strisce chiare
                    if (lume > .001) s.emission += lerp(half3(.008, .1, .6), half3(.11, .56, 1), lume) * (.022 + 1.35 * lume) * _Buio;
                    #if defined(_COTTAVELO)
                    s.alpha = tinta.a;
                    #endif
                    half3 c = Illumina(d, s) + Contorno(nw, d.viewDirectionWS, tinta.rgb, .5);
                    #if !defined(_COTTAVELO)
                    if (i.k.y > 3.5 && i.k.y < 4.5) { // squame cangianti: verdi di fronte, azzurre di taglio. La bocca, rossa, no
                        half g = 1 - saturate(dot(nw, d.viewDirectionWS)); half3 h = normalize(sole.direction + d.viewDirectionWS);
                        half3 riflesso = lerp(lerp(half3(.12, 1, .36), half3(.05, .9, .5), saturate(g * 2)), half3(.05, .6, .8), saturate(g * 2 - 1)) * step(tinta.r, tinta.g * .5 + .02);
                        c += riflesso * orm.r * (pow(saturate(dot(nw, h)), 40) * sole.color * sole.shadowAttenuation * .5 + d.bakedGI * (.12 + g * g * .5));
                    }
                    #endif
                    return half4(Vela(c, i.ws), s.alpha);
                }
            #endif
                half4 a = Tinta(i); SurfaceData s = (SurfaceData)0; s.alpha = 1;
            #if defined(_FOGLIA)
                a.a = (a.a - .42) / max(fwidth(a.a), .0001) + .5; clip(a.a - .01); s.alpha = saturate(a.a);
            #endif
                s.albedo = a.rgb * 2 * i.c.rgb; s.occlusion = i.c.a;
            #if defined(_LONTANO)
                s.smoothness = .2; s.normalTS = half3(0, 0, 1);
            #else
                half3 orm = SAMPLE_TEXTURE2D_ARRAY(_Orm, sampler_Orm, i.uv.xy, i.k.x).rgb; s.smoothness = 1 - orm.g; s.metallic = orm.b;
                s.normalTS = UnpackNormal(SAMPLE_TEXTURE2D_ARRAY(_Normali, sampler_Normali, i.uv.xy, i.k.x));
            #endif
                if (i.k.y > 4.5) { s.smoothness = min(s.smoothness, .15); s.metallic = 0; } // l'osso e il ventre del serpente: opachi e ruvidi
                UNITY_BRANCH if (i.k.y < -.5 && i.ws.y < 3.6) { half2 colpo = Schiaffo(i.ws, abs(i.n.x) > abs(i.n.z) ? i.ws.z : i.ws.x); s.albedo *= lerp(1, .42, colpo.x); s.smoothness = lerp(s.smoothness, .8, colpo.y); }
            #if defined(_FOGLIA)
                if (i.k.x > 6.5 && i.k.x < 7.5) { s.albedo = i.c.rgb; s.normalTS = half3(0, 0, 1); } // l'emblema ha già il suo colore
            #endif
            #if defined(_PADRONE)
                float2 ex = ddx(i.uv.zw), ey = ddy(i.uv.zw);
                if (i.uv.z > .002 && i.uv.w > .002 && i.uv.z < .998 && i.uv.w < .998) {
                    // Il teschio ha il colore delle strisce: il contorno del colore della tela lo stacca anche dove ci passa sopra.
                    half orlo = 0; [unroll] for (int k = 0; k < 8; k++) { float2 g; sincos(k * .7854, g.x, g.y); orlo = max(orlo, SAMPLE_TEXTURE2D_ARRAY_GRAD(_Tinte, sampler_Tinte, clamp(i.uv.zw + g * .026, .004, .996), 7, ex, ey).a); }
                    s.albedo = lerp(s.albedo, i.tela, orlo * .95);
                    half4 segno = SAMPLE_TEXTURE2D_ARRAY_GRAD(_Tinte, sampler_Tinte, i.uv.zw, 7, ex, ey); // occhi e denti sono chiari, o scuri se il teschio è chiaro
                    s.albedo = lerp(s.albedo, lerp(i.fascia, dot(i.fascia, .33) < .25 ? half3(.9, .82, .65) : half3(.02, .02, .02), segno.r), saturate(segno.a * 1.25));
                }
            #endif
                s.albedo = saturate(s.albedo);
                half3 n = normalize(i.n), t = normalize(i.t.xyz), b = cross(n, t) * i.t.w; half3 nw = normalize(s.normalTS.x * t + s.normalTS.y * b + s.normalTS.z * n); if (!davanti) nw = -nw;
            #if defined(_FOGLIA) // l'erba e le foglie prendono luce dall'alto anche sul rovescio
                nw = normalize(nw + half3(0, .9, 0));
            #endif
                InputData d = Punto(i.ws, i.cs, nw); d.tangentToWorld = half3x3(t, b, n);
            #if defined(_FOGLIA)
                d.shadowCoord = TransformWorldToShadowCoord(i.calma);
                { Light sole = SoleVicino(d.shadowCoord, i.ws); s.emission = s.albedo * sole.color * saturate(dot(-nw, sole.direction) + .35) * .3 * sole.shadowAttenuation; }
            #endif
            #if defined(_VELO) // una membrana sottile e bagnata: più trasparente verso l'orlo, che è più chiaro, e più piena sulle venature. La luce la attraversa
                Light sole = SoleVicino(d.shadowCoord, i.ws); s.smoothness = .58;
                s.emission = half3(.3, .65, .8) * sole.color * saturate(dot(-nw, sole.direction)) * .65 * sole.shadowAttenuation;
                s.alpha = lerp(lerp(.35, .2, smoothstep(.22, .6, i.c.g)), .55, smoothstep(.36, .28, a.g));
            #endif
                half lume = -1 - i.uv.z; // la medusa di notte brilla dalle strisce chiare
                if (lume > .001) s.emission += lerp(half3(.008, .1, .6), half3(.11, .56, 1), lume) * (.022 + 1.35 * lume) * _Buio;
                half3 c = Illumina(d, s);
            #if !defined(_FOGLIA)
                c += Contorno(nw, d.viewDirectionWS, s.albedo, 0);
            #endif
                if (i.k.y > 3.5 && i.k.y < 4.5 && max(i.c.r, i.c.g) < .25) { // squame cangianti: verde di fronte, blu e viola di taglio
                    half g = 1 - saturate(dot(nw, d.viewDirectionWS)); Light sole = GetMainLight(); half3 h = normalize(sole.direction + d.viewDirectionWS);
                    c += lerp(lerp(half3(.05, .5, .2), half3(.05, .15, .7), saturate(g * 2)), half3(.4, .05, .6), saturate(g * 2 - 1)) * (pow(saturate(dot(nw, h)), 24) * sole.color + d.bakedGI * g * .5);
                }
                return half4(Vela(c, i.ws), s.alpha);
            }
            ENDHLSL
        }
        Pass {
            Name "ShadowCaster" Tags { "LightMode" = "ShadowCaster" } ZWrite On ColorMask 0 Cull [_Lati]
            HLSLPROGRAM
            #pragma vertex Ombra
            #pragma fragment Buio
            #pragma multi_compile_vertex _ _CASTING_PUNCTUAL_LIGHT_SHADOW
            V Ombra(A i) {
                V o = Prepara(i);
            #if defined(_FOGLIA)
                o.ws = o.calma;
            #endif
                o.cs = PostoOmbra(o.ws, o.n);
            #if defined(_PERSONA) // il vetro della lanterna che uno porta non copre la sua luce
                if (o.c.r > .2) o.cs = float4(2, 2, 2, 1);
            #endif
                return o; }
            half4 Buio(V i) : SV_Target {
            #if defined(_ACCESO) // il vetro acceso non fa ombra alla sua stessa luce
                discard;
            #endif
                Buca(i); return 0; }
            ENDHLSL
        }
        Pass {
            Name "DepthOnly" Tags { "LightMode" = "DepthOnly" } ZWrite On ColorMask R Cull [_Lati]
            HLSLPROGRAM
            #pragma vertex Punta
            #pragma fragment Fondo
            half4 Fondo(V i) : SV_Target { Buca(i); return i.cs.z; }
            ENDHLSL
        }
        Pass {
            Name "DepthNormals" Tags { "LightMode" = "DepthNormals" } ZWrite On Cull [_Lati]
            HLSLPROGRAM
            #pragma vertex Punta
            #pragma fragment Verso
            half4 Verso(V i, bool davanti : SV_IsFrontFace) : SV_Target { Buca(i); return half4(normalize(i.n) * (davanti ? 1 : -1), 0); }
            ENDHLSL
        }
    }
}
