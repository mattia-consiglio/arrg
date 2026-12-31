// Le scie delle navi: acqua rimescolata, onde di prua e onde lunghe. Un nastro per ogni tratto di mare percorso.
Shader "Arrg/Scie" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent-60" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend SrcAlpha OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _MAIN_LIGHT_SHADOWS
            #pragma multi_compile_fragment _ _ADDITIONAL_LIGHTS
            #pragma multi_compile_fragment _ _CLUSTER_LIGHT_LOOP
            #pragma multi_compile_fragment _ _MARE_RICCO
            #include "Schiuma.hlsl"
            #if defined(_MARE_RICCO) // le onde lunghe non sono mai righe tirate col pettine
                #define ONDEGGIA (Rumore(p * .16) * 7)
            #else
                #define ONDEGGIA 0
            #endif
            // scia: posto nel nastro, età, forza, tipo (0 rimescolata, 1 onda di prua, 2 onde lunghe). corso: quanto si vedeva la nave, distanza da lei, lunghezza dell'onda, mezza larghezza
            struct V { float4 cs : SV_POSITION; float2 p : TEXCOORD0; float4 scia : TEXCOORD1; float4 corso : TEXCOORD2; };
            V Punta(float3 p : POSITION, float4 scia : TEXCOORD0, float4 corso : TEXCOORD1) { V o; o.p = p.xz; o.scia = scia; o.corso = corso; o.cs = SulMare(p.xz, .045); return o; }
            half4 Colore(V i) : SV_Target {
                float2 p = i.p; float u = i.scia.x, eta = saturate(i.scia.y), forza = i.scia.z, mosso = Rumore(p * 1.3 + _Ora * .2) - .5, fine = Rumore(p * 3.1 - _Ora * .3) - .5, giro = 6.2832 / max(i.corso.z, .5); half4 c = 0;
                #if defined(_MARE_RICCO) // quando la nave rallenta il nastro si stringe e si piega: lì l'onda si spegne invece di diventare una riga
                    float piega = (1 - smoothstep(1.25, 2, length(Pendenza(u, p)) * i.corso.w)) * smoothstep(.02, .3, forza);
                #endif
                if (i.scia.w > 1.5) {
                    float lato = abs(u) * i.corso.w, ondeggia = ONDEGGIA,
                        fase = giro * (i.corso.y + lato * lato * .055) + ondeggia, storto = giro * 1.35 * (i.corso.y * .58 + lato * 1.25);
                    float orlo = smoothstep(.45, .85, abs(u)) * (1 - smoothstep(.92, 1, abs(u))), mezzo = 1 - smoothstep(.5, .95, abs(u));
                    float2 pende = -sin(fase + mosso * 1.3) * .055 * mezzo * i.corso.z * Pendenza(fase, p) - sin(storto + mosso * 1.6) * .085 * orlo * i.corso.z * Pendenza(storto, p);
                    c = Versante(pende * (.75 + mosso)); c.a *= forza * pow(1 - eta, 1.4) * (1 - smoothstep(.7, 1.8, fwidth(fase))) * smoothstep(0, .06, eta);
                #if defined(_MARE_RICCO)
                    c.a *= .28 * smoothstep(.4, .75, Rumore(p * .23 + 5) * .6 + Rumore(p * .8) * .4); // a chiazze, non a pettine
                    c.a *= piega;
                #endif
                } else if (i.scia.w > .5) {
                    float via = u + mosso * .7, cresta = exp(-via * via * 5), rotta = .62 + .38 * cos(giro * 1.7 * i.corso.y + u * 2.4 + mosso * 2);
                    c = Versante(-3.4 * via * cresta * i.corso.w * Pendenza(u, p)); c.a *= forza * (1 - smoothstep(.25, 1, eta)) * (1 - smoothstep(.7, 1, abs(u)));
                    
                    half quanta = forza * cresta * (1.05 - eta * 2.6) * lerp(1, rotta, smoothstep(.02, .25, eta));
                #if defined(_MARE_RICCO)
                    c.a *= .55 * piega; quanta *= piega;
                #endif
                #if defined(_MARE_RICCO)
                    half4 bianca = Bianco(p, quanta * 1.12); bianca.a *= .92; c = Sopra(c, bianca);
                #else
                    c = Sopra(c, half4(.8, .91, .9, Pizzo(p, quanta) * .9));
                #endif
                } else {
                    float via = abs(u + mosso * .35 + fine * .2), corpo = 1 - smoothstep(.55, 1, via), taglio = exp(-pow((via - .72) / .16, 2));
                    c = half4(.075, .39, .43, corpo * forza * .5 * pow(1 - eta, 1.2)); float quanta = forza * (corpo * (.4 * exp(-eta * 9) + .58 * (1 - eta)) + taglio * (.52 - eta * .7));
                #if defined(_MARE_RICCO) // la scia si dissolve: prima si buca, poi restano isole di bolle sempre più rade
                    half4 bianca = Bianco(p, quanta * lerp(1, .5 + .55 * Rumore(p * .5), smoothstep(.02, .4, eta))); bianca.rgb = lerp(bianca.rgb, half3(.48, .72, .74), eta * .6); bianca.a *= .94 * (1 - eta * .6); c = Sopra(c, bianca);
                #else
                    c = Sopra(c, half4(lerp(half3(.48, .72, .74), half3(.82, .92, .91), saturate(.62 + fine * .9 + mosso * .7 - eta)), Pizzo(p, quanta) * .92 * (1 - eta * .6)));
                #endif
                }
                return half4(Rischiara(c.rgb, p, i.cs), c.a * i.corso.x);
            }
            ENDHLSL
        }
    }
}
