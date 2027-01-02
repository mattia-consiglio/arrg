// Il mare di un quadrato del mondo: a riva onde che si rompono, al largo onde fitte su un fondale sempre più scuro.
Shader "Arrg/Mare" {
    Properties {
        [NoScaleOffset] _Riva("Distanza dalla costa, fondo, scogli", 2D) = "white" {}
        [NoScaleOffset] _RivaFine("Distanza dalla costa in metri", 2D) = "white" {}
        _Centro("Centro nel gioco", Vector) = (0, 0, 0, 0)
        _Acqua("Colore di questo mare", Vector) = (1, 1, 1, 1)
        [HideInInspector] _Porto0("Porto 0", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto1("Porto 1", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto2("Porto 2", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto3("Porto 3", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto4("Porto 4", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto5("Porto 5", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto6("Porto 6", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto7("Porto 7", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto8("Porto 8", Vector) = (1000000, 1000000, 0, 0)
        [HideInInspector] _Porto9("Porto 9", Vector) = (1000000, 1000000, 0, 0)
    }
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "RenderType" = "Opaque" "Queue" = "Geometry+10" }
        HLSLINCLUDE
        #pragma target 4.5
        #include "Packages/com.unity.render-pipelines.universal/ShaderLibrary/Core.hlsl"
        #include "Riva.hlsl"
        CBUFFER_START(UnityPerMaterial) float4 _Centro; half4 _Acqua; float4 _Porto0, _Porto1, _Porto2, _Porto3, _Porto4, _Porto5, _Porto6, _Porto7, _Porto8, _Porto9; CBUFFER_END // molo di ogni porto, e 1 se è del giocatore: stanno qui perché ogni mare abbia i suoi, anche quando se ne disegnano tanti insieme
        TEXTURE2D(_Riva); SAMPLER(sampler_Riva); TEXTURE2D(_RivaFine); SAMPLER(sampler_RivaFine); TEXTURE2D(_Onde); SAMPLER(sampler_Onde); half _Mappa; float4 _Meduse[4]; int _QuanteMeduse;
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
            #pragma multi_compile_fragment _ _MARE_RICCO
            #define PASSO 1200.0
            /// La distanza dalla riva in metri, senza gradini: quattro letture che lisciano le caselle da un metro.
            float Liscia(float2 uv) {
                const float lato = 1136; float2 x = uv * lato - .5, f = frac(x); x -= f; float2 f2 = f * f, f3 = f2 * f, w0 = (1 - f) * (1 - f) * (1 - f) / 6, w1 = (4 - 6 * f2 + 3 * f3) / 6, w3 = f3 / 6, w2 = 1 - w0 - w1 - w3;
                float2 g0 = w0 + w1, g1 = w2 + w3, a = (x - .5 + w1 / g0) / lato, b = (x + 1.5 + w3 / g1) / lato;
                return lerp(lerp(SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, a, 0).r, SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, float2(b.x, a.y), 0).r, g1.x), lerp(SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, float2(a.x, b.y), 0).r, SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, b, 0).r, g1.x), g1.y);
            }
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
                half3 mare = blu * tinta; float alza = 0; half schiuma = 0; half2 pendio = 0;
                UNITY_BRANCH if (riva < 19) {
                #if defined(_MARE_RICCO)
                    if (terra < muro) riva = max(Liscia((p - _Centro.xy) / PASSO + .5), .02); // qui il mare si vede, quindi è mare anche dove la riva passa per un pelo
                #endif
                    float giro = riva / 7.5 + Giro(p), onda = floor(giro), dietro = giro - onda, grande = .45 + .55 * smoothstep(.25, .65, Rumore(p * .055 + onda * 5.3));
                    
                #if defined(_MARE_RICCO)
                    grande = .45 + .55 * Grossa(p, floor(giro + .25) - 1); // la cresta è di un'onda sola da tutte e due le parti
                #endif
                    float cresce = smoothstep(17, 6, riva) * smoothstep(-.5, .6, riva) * grande, rompe = smoothstep(7.5, 3.2, riva + (increspa - .5) * 3.5) * smoothstep(.35, .75, grande);
                    float fronte = smoothstep(.8, 1, dietro), filo = max(smoothstep(.9, .99, dietro), 1 - smoothstep(0, .12, dietro)), cavo = smoothstep(.58, .8, dietro) * (1 - fronte);
                #if defined(_MARE_RICCO)
                    fronte *= 1 - smoothstep(.965, 1, dietro); // la cresta lontana sfuma da tutte e due le parti
                #endif
                    float letto = Rumore(p * .21) * .6 + Rumore(p * .55 + 3) * .4, vicino = 1 - smoothstep(0, 14, riva + (letto - .5) * 5);
                    half3 basso = lerp(half3(.05, .4, .45), half3(.15, .59, .56), smoothstep(.35, .85, vicino));
                    basso = lerp(basso, half3(.42, .64, .5), smoothstep(.8, 1, vicino) * (1 - scoglio)); basso = lerp(basso, half3(.045, .25, .27), scoglio * .6 * smoothstep(.3, .6, letto));
                    basso *= 1 + clamp(chiaro * .55 + (cresta - .5) * .7, -.3, .45) * calmo; // la luce che passa tra le increspature balla sul fondo
                    mare = lerp(blu, basso, smoothstep(0, 1, vicino)) * tinta; float vivo = cresce * calmo; mare *= 1 - cavo * vivo * .26; mare = lerp(mare, half3(.15, .66, .62) * tinta, fronte * vivo * .55);
                #if defined(_MARE_RICCO)
                    // L'onda ha un'altezza vera: la faccia verso terra è ripida, il dorso dolce. Da che parte sta la terra lo dice la costa stessa.
                    float2 uv = (p - _Centro.xy) / PASSO + .5, passo = float2(2.5 / PASSO, 0);
                    float2 largoVerso = float2(SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, uv + passo, 0).r - SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, uv - passo, 0).r, SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, uv + passo.yx, 0).r - SAMPLE_TEXTURE2D_LOD(_RivaFine, sampler_RivaFine, uv - passo.yx, 0).r); largoVerso /= max(length(largoVerso), .001);
                    float faccia = smoothstep(.8, .9, dietro) * (1 - smoothstep(.97, 1, dietro)), dorso = smoothstep(0, .06, dietro) * (1 - smoothstep(.1, .5, dietro)), chiude = smoothstep(8, 4.5, riva + (increspa - .5) * 3) * smoothstep(.4, .8, grande);
                    pendio = largoVerso * ((faccia * 1.5 - dorso * .5) * vivo); mare *= 1 + clamp(dot(pendio, half2(.42, .9)) * .8, -.35, .55); mare = lerp(mare, half3(.1, .6, .55) * tinta, faccia * vivo * .5);
                    // Quando si chiude, il bianco rotola in testa e si lascia dietro una coperta di schiuma che si buca e si sfilaccia.
                    float rotto = dietro + (Rumore(p * 1.9 + t * .4) - .5) * .09, testa = max(smoothstep(.83, .92, rotto), 1 - smoothstep(.02, .13, dietro)), coperta = pow(1 - dietro, 1.6) * smoothstep(9, 2, riva); float2 tira = p - largoVerso * (riva * .22);
                    float fresca = 1 - frac(Giro(p)), quanta = chiude * max(testa * (.75 + .4 * Rumore(p * 1.7 - t * .3)), coperta * .72); quanta = max(quanta, filo * vivo * smoothstep(.5, .8, increspa) * .55);
                    // Contro una parete l'onda si schianta tutta insieme: il bianco esplode nel momento in cui la tocca, si allarga verso il largo, ricade e torna indietro.
                    float botto = frac(Giro(p)), colpita = .35 + .65 * grande, fin = 1 + 5 * colpita * (1 - exp(-botto * 5)) + (increspa - .5) * 2.4;
                    quanta = max(quanta, scoglio * smoothstep(fin, fin - 2.2, riva) * (.15 + colpita * pow(1 - botto, 1.5)));
                    quanta = max(quanta, scoglio * smoothstep(.84, .95, botto) * smoothstep(2.6, .6, riva) * (.4 + .7 * colpita));
                    float torna = riva - 1 - botto * 9, eco = scoglio * exp(-torna * torna * 1.6) * smoothstep(.05, .2, botto) * smoothstep(.95, .35, botto) * colpita; quanta = max(quanta, eco * (.5 + .5 * increspa)); mare = lerp(mare, half3(.16, .62, .6) * tinta, eco * .35);
                    quanta = max(quanta, smoothstep(1.3, .1, riva + (Rumore(p * 1.4 + float2(t * .3, -t * .2)) - .5) * .9) * (.3 + .55 * fresca) * smoothstep(-1.4, .1, riva));
                    // Sul filo della sabbia acqua e schiuma sono le stesse del velo che sale sulla spiaggia: così non si vede dove finisce uno e comincia l'altro.
                    float passo1 = 1 - fresca, unisce = smoothstep(2.6, .1, riva) * (1 - scoglio); quanta = lerp(quanta, Coperta(passo1), unisce); mare = lerp(mare, ACQUA_BASSA * tinta, unisce);
                    alza = unisce * .6; // sul filo la sabbia, un dito più alta, non deve fare ombra sull'acqua
                    half4 bianca = Bianco(tira, quanta); bianca.a *= .94 - _Mappa * .35; mare = lerp(mare, bianca.rgb, bianca.a); schiuma = bianca.a;
                #else
                    schiuma = rompe * max(filo * (.55 + .45 * smoothstep(.3, .6, Rumore(p * 1.7 - t * .2))), Pizzo(p, max(1 - dietro * 1.5, 0)) * .8);
                    schiuma = max(schiuma, filo * vivo * smoothstep(.55, .8, increspa) * .45);
                    float colpo = 1 - frac(Giro(p)), bordo = riva - scoglio * (.1 + 3.4 * colpo * colpo * smoothstep(0, .06, 1 - colpo) + .9 * smoothstep(.08, 0, colpo)) /* contro una parete il bianco esplode quando l'onda la tocca, poi si ritira */ + (Rumore(p * 1.4 + float2(t * .3, -t * .2)) - .5) * 1.1;
                    schiuma = max(schiuma, smoothstep(.75, .15, bordo) * .9 * lerp(.12, 1, smoothstep(-1.4, .1, riva))); // dove il mare entra nella sabbia resta un velo, non una macchia bianca schiuma = max(schiuma, Pizzo(p + float2(t * .12, 0), .35 + .35 * colpo) * smoothstep(3.4, 1, riva - scoglio) * .75);
                    schiuma *= .9 - _Mappa * .35; mare = lerp(mare, half3(.8, .91, .9), schiuma);
                #endif
                }
                UNITY_BRANCH if (_Mappa > 0 && terra < 17) {
                    // Sulla mappa ogni costa ha un alone: tela di vela per i porti propri, vinaccia per quelli nemici. Dove si toccano sfumano l'uno nell'altro.
                    float miei = 1e9, loro = 1e9;
                    float4 porti[10] = { _Porto0, _Porto1, _Porto2, _Porto3, _Porto4, _Porto5, _Porto6, _Porto7, _Porto8, _Porto9 }; for (int k = 0; k < 10; k++) { float d = distance(p, porti[k].xy); if (porti[k].z > .5) miei = min(miei, d); else loro = min(loro, d); }
                    half3 alone = lerp(half3(.2542, .0137, .0685), half3(.9387, .7913, .4793), smoothstep(-22, 22, loro - miei));
                    half forte = ((1 - smoothstep(3, 17, terra)) * .55 + (1 - smoothstep(4.2, 5.8, terra)) * .21) * _Mappa;
                    // Mescolati come li vede l'occhio: altrimenti il mare schiarirebbe la vinaccia più della tela.
                    half3 misto = lerp(sqrt(mare), sqrt(alone), forte); mare = misto * misto;
                }
                half2 g = pende * .55 + (e.yx - .5) * .35 - pendio * .5; half cavalca = 1 - .9 * saturate(length(pendio) * 1.5); /* sulla cresta che si alza niente macchie di sole o di luna */ half3 n = normalize(half3(g.x, 1, -g.y) * half3(calmo, 1, calmo));
                float3 mosso = i.ws + float3(g.x * .5, alza, g.y * .5); // le onde muovono il bordo delle ombre
                InputData inputData = Punto(i.ws, i.cs, n); inputData.shadowCoord = TransformWorldToShadowCoord(mosso);
                half3 v = inputData.viewDirectionWS; Light sole = SoleVicino(inputData.shadowCoord, i.ws); sole.color *= 1 - .42 * _Buio; /* di notte l'acqua resta scura: ciò che ci sta sopra si stacca */ half lucido = 1 - schiuma;
                half3 luce = SampleSH(half3(0, 1, 0)) + sole.color * (saturate(dot(half3(n.x * .5, 1, n.z * .5), sole.direction)) * sole.shadowAttenuation);
                half fre = .02 + .5 * pow(1 - saturate(dot(n, v)), 5); half3 brilla = sole.color * (pow(saturate(dot(n, normalize(sole.direction + v))), 180) * 2.2 * cavalca * sole.shadowAttenuation * calmo) + SampleSH(half3(0, 1, 0)) * fre;
                #if defined(_ADDITIONAL_LIGHTS)
                uint quante = GetAdditionalLightsCount();
                LIGHT_LOOP_BEGIN(quante)
                    Light l = GetAdditionalLight(lightIndex, i.ws, half4(1, 1, 1, 1)); half3 lc = l.color * (l.distanceAttenuation * l.shadowAttenuation);
                    luce += lc * saturate(dot(n, l.direction)); brilla += lc * pow(saturate(dot(n, normalize(l.direction + v))), 60) * .5;
                LIGHT_LOOP_END
                #endif
                for (int j = 0; j < _QuanteMeduse; j++) { // l'acqua attorno a una medusa brilla
                    float2 da = (p - _Meduse[j].xy) / _Meduse[j].z; half resta = saturate(1 - dot(da, da));
                    if (_Meduse[j].w >= 0) { brilla += half3(.012, .2, .62) * (.3 * resta * resta * _Meduse[j].w); continue; }
                    // Attorno ai barili si accende il plancton: un velo azzurro che si muove con l'acqua, venature più chiare e qualche scintilla.
                    half nube = RumoreV(p * .32 + float2(t * .16, -t * .11)), vena = 1 - abs(RumoreV(p * .9 + float2(-t * .2, t * .17) + nube * 2) * 2 - 1), grana = RumoreV(p * 5 + float2(t * .5, t * .3));
                    half orlo = smoothstep(0, .75, resta + (nube - .5) * .5) * smoothstep(0, .12, resta);
                    brilla -= (half3(.015, .2, .4) * (orlo * (.35 + .65 * nube)) + half3(.05, .5, .72) * (orlo * pow(vena, 5) * .55) + half3(.25, .9, 1) * (orlo * smoothstep(.8, .95, grana) * .5)) * _Meduse[j].w;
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
