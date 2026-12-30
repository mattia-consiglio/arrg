// Il mare di un quadrato del mondo: a riva onde che si rompono, al largo onde fitte su un fondale sempre più scuro.
Shader "Arrg/Mare" {
    Properties {
        [NoScaleOffset] _Riva("Distanza dalla costa, fondo, scogli", 2D) = "white" {}
        _Centro("Centro nel gioco", Vector) = (0, 0, 0, 0)
        _Acqua("Colore di questo mare", Vector) = (1, 1, 1, 1)
    }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "RenderType" = "Opaque" "Queue" = "Geometry+10" }
        HLSLINCLUDE
        #pragma target 4.5
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Comune.hlsl"
        CBUFFER_START(UnityPerMaterial) float4 _Centro; half4 _Acqua; CBUFFER_END
        TEXTURE2D(_Riva); SAMPLER(sampler_Riva); TEXTURE2D(_Onde); SAMPLER(sampler_Onde); half _Mappa; float4 _Porti[10]; float4 _Meduse[4]; int _QuanteMeduse; // molo di ogni porto, e 1 se è del giocatore
        struct V { float4 cs : SV_POSITION; float3 ws : TEXCOORD0; };
        V Punta(float3 p : POSITION) { V o; o.ws = TransformObjectToWorld(p); o.cs = TransformWorldToHClip(o.ws); return o; }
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
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #define PASSO 1200.0
            // la stessa onda che si vede arrivare è quella che sale sulla sabbia e sbatte sugli scogli
            float Giro(float2 p) { return _Ora * .15 + Rumore(p * .021) * 3 + Rumore(p * .09) * .4; }
            float Pizzo(float2 p, float resta) {
                float2 q = p + float2(Rumore(p * .8), Rumore(p * .8 + 9)) * 1.3; float rete = min(abs(Rumore(q * 1.05) - .5), abs(Rumore(q * 2.3 + 4) - .5) * 1.3);
                return smoothstep(.02 + resta * .17, resta * .17 - .03, rete) * smoothstep(0, .15, resta);
            }
            half4 Colore(V i) : SV_Target {
                float2 p = NelGioco(i.ws); float t = _Ora;
                float gonfia = Rumore(p * .055 + float2(t * .12, t * .07)), increspa = Rumore(p * .32 + float2(-t * .35, t * .28));
                half3 costa = SAMPLE_TEXTURE2D(_Riva, sampler_Riva, (p - _Centro.xy) / PASSO + .5).rgb;
                float terra = (costa.r * 255 - 40) / 10, fondo = costa.g * 127.5; half scoglio = costa.b;
                // contro le mura l'acqua sbatte come sugli scogli, tranne in mezzo ai varchi
                float2 lato = abs(p - _Centro.xy); float orlo = PASSO / 2 - max(lato.x, lato.y), muro = max(abs(orlo) - 5, 0), lungo = min(lato.x, lato.y), accanto = 24 - min(lungo, abs(lungo - 400));
                if (accanto > 0) muro = length(float2(muro, accanto));
                float riva = min(terra, muro); scoglio = max(scoglio, step(muro, terra)); half3 tinta = lerp(1, _Acqua.rgb, smoothstep(0, 70, orlo));
                // tre treni di onde che si incrociano: lunghe, medie e increspature
                half3 a = SAMPLE_TEXTURE2D(_Onde, sampler_Onde, (p + float2(t * 1.5, t)) / 83).rgb;
                half3 b = SAMPLE_TEXTURE2D(_Onde, sampler_Onde, (p.yx * float2(1, -1) + float2(-t * .9, t * 1.3)) / 37).rgb;
                half3 c = SAMPLE_TEXTURE2D(_Onde, sampler_Onde, (p + float2(t * .6, -t * .9)) / 17).rgb;
                half3 e = SAMPLE_TEXTURE2D(_Onde, sampler_Onde, (p.yx + float2(t * .5, t * .7)) / 5.3).rgb;
                half2 pende = (a.xy - .5) + (half2(-b.y, b.x) - half2(-.5, .5)) * .8 + (c.xy - .5) * .4; half cresta = a.z * .5 + b.z * .32 + c.z * .18;
                half largo = smoothstep(5, 24, riva + fondo * .2), calmo = 1 - _Mappa * .75, chiaro = dot(pende, half2(.42, .9));
                half3 blu = lerp(half3(.026, .225, .355), half3(.008, .085, .19), smoothstep(8, 85, fondo + (gonfia - .5) * 14));
                blu *= 1 + clamp(chiaro * 1.25 + (cresta - .5) * .9, -.5, .8) * largo * calmo;
                blu += half3(.01, .085, .09) * smoothstep(.52, .8, cresta) * largo * calmo;
                blu += half3(.24, .35, .39) * smoothstep(.36, .8, chiaro) * largo * calmo * .6;
                half3 mare = blu * tinta; half schiuma = 0;
                UNITY_BRANCH if (riva < 19) {
                    float giro = riva / 7.5 + Giro(p), onda = floor(giro), dietro = giro - onda, grande = .45 + .55 * smoothstep(.25, .65, Rumore(p * .055 + onda * 5.3));
                    float cresce = smoothstep(17, 6, riva) * smoothstep(-.5, .6, riva) * grande, rompe = smoothstep(7.5, 3.2, riva + (increspa - .5) * 3.5) * smoothstep(.35, .75, grande);
                    float fronte = smoothstep(.8, 1, dietro), filo = max(smoothstep(.9, .99, dietro), 1 - smoothstep(0, .12, dietro)), cavo = smoothstep(.58, .8, dietro) * (1 - fronte);
                    float letto = Rumore(p * .21) * .6 + Rumore(p * .55 + 3) * .4, vicino = 1 - smoothstep(0, 14, riva + (letto - .5) * 5);
                    half3 basso = lerp(half3(.05, .4, .45), half3(.15, .59, .56), smoothstep(.35, .85, vicino));
                    basso = lerp(basso, half3(.42, .64, .5), smoothstep(.8, 1, vicino) * (1 - scoglio)); basso = lerp(basso, half3(.045, .25, .27), scoglio * .6 * smoothstep(.3, .6, letto));
                    basso *= 1 + clamp(chiaro * .55 + (cresta - .5) * .7, -.3, .45) * calmo; // la luce che passa tra le increspature balla sul fondo
                    mare = lerp(blu, basso, smoothstep(0, 1, vicino)) * tinta; float vivo = cresce * calmo; mare *= 1 - cavo * vivo * .26; mare = lerp(mare, half3(.15, .66, .62) * tinta, fronte * vivo * .55);
                    schiuma = rompe * max(filo * (.55 + .45 * smoothstep(.3, .6, Rumore(p * 1.7 - t * .2))), Pizzo(p, max(1 - dietro * 1.5, 0)) * .8);
                    schiuma = max(schiuma, filo * vivo * smoothstep(.55, .8, increspa) * .45);
                    float colpo = 1 - frac(Giro(p)), bordo = riva - scoglio * (.5 + 1.6 * colpo) + (Rumore(p * 1.4 + float2(t * .3, -t * .2)) - .5) * 1.1;
                    schiuma = max(schiuma, smoothstep(.75, .15, bordo) * .9 * lerp(.12, 1, smoothstep(-1.4, .1, riva))); // dove il mare entra nella sabbia resta un velo, non una macchia bianca schiuma = max(schiuma, Pizzo(p + float2(t * .12, 0), .35 + .35 * colpo) * smoothstep(3.4, 1, riva - scoglio) * .75);
                    schiuma *= .9 - _Mappa * .35; mare = lerp(mare, half3(.8, .91, .9), schiuma);
                }
                UNITY_BRANCH if (_Mappa > 0 && terra < 17) {
                    // Sulla mappa ogni costa ha un alone: tela di vela per i porti propri, vinaccia per quelli nemici. Dove si toccano sfumano l'uno nell'altro.
                    float miei = 1e9, loro = 1e9;
                    for (int k = 0; k < 10; k++) { float d = distance(p, _Porti[k].xy); if (_Porti[k].z > .5) miei = min(miei, d); else loro = min(loro, d); }
                    half3 alone = lerp(half3(.2542, .0137, .0685), half3(.9387, .7913, .4793), smoothstep(-22, 22, loro - miei));
                    half forte = ((1 - smoothstep(3, 17, terra)) * .55 + (1 - smoothstep(4.2, 5.8, terra)) * .21) * _Mappa;
                    // Mescolati come li vede l'occhio: altrimenti il mare schiarirebbe la vinaccia più della tela.
                    half3 misto = lerp(sqrt(mare), sqrt(alone), forte); mare = misto * misto;
                }
                half2 g = pende * .55 + (e.yx - .5) * .35; half3 n = normalize(half3(g.x, 1, -g.y) * half3(calmo, 1, calmo));
                float3 mosso = i.ws + float3(g.x, 0, g.y) * .5; // le onde muovono il bordo delle ombre
                InputData inputData = Punto(i.ws, i.cs, n); inputData.shadowCoord = TransformWorldToShadowCoord(mosso);
                half3 v = inputData.viewDirectionWS; Light sole = GetMainLight(inputData.shadowCoord); half lucido = 1 - schiuma;
                half3 luce = SampleSH(half3(0, 1, 0)) + sole.color * (saturate(dot(half3(n.x * .5, 1, n.z * .5), sole.direction)) * sole.shadowAttenuation);
                half fre = .02 + .5 * pow(1 - saturate(dot(n, v)), 5); half3 brilla = sole.color * (pow(saturate(dot(n, normalize(sole.direction + v))), 180) * 2.2 * sole.shadowAttenuation * calmo) + SampleSH(half3(0, 1, 0)) * fre;
                #if defined(_ADDITIONAL_LIGHTS)
                uint quante = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(quante)
                    Light l = GetAdditionalLight(lightIndex, i.ws, half4(1, 1, 1, 1)); half3 lc = l.color * (l.distanceAttenuation * l.shadowAttenuation);
                    luce += lc * saturate(dot(n, l.direction)); brilla += lc * pow(saturate(dot(n, normalize(l.direction + v))), 60) * .5;
                LIGHT_LOOP_END
                #endif
                for (int j = 0; j < _QuanteMeduse; j++) { // l'acqua attorno a una medusa brilla
                    float2 da = (p - _Meduse[j].xy) / _Meduse[j].z; half resta = saturate(1 - dot(da, da)); brilla += half3(.012, .2, .62) * (.3 * resta * resta * _Meduse[j].w);
                }
                return half4(Vela(mare * luce + brilla * lucido, i.ws), 1);
            }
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
            half4 Verso(V i) : SV_Target { return half4(0, 1, 0, 0); }
            ENDHLSL
        }
    }
}
