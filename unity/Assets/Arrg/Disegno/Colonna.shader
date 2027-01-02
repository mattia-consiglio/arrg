// La colonna d'acqua che si alza quando un'onda sbatte su una scogliera: prima è acqua piena, verde e lucida, poi in cima si sfrangia, imbianca e ricade in schiuma.
// Come per gli spruzzi il computer dice solo dove sono i pezzi di costa: il momento e la forma li calcola la scheda grafica.
Shader "Arrg/Colonna" {
    SubShader {
        Tags { "RenderPipeline" = "UniversalPipeline" "Queue" = "Transparent+37" }
        Pass {
            Name "ForwardLit" Tags { "LightMode" = "UniversalForward" } Blend One OneMinusSrcAlpha ZWrite Off Cull Off
            HLSLPROGRAM
            #pragma target 4.5
            #pragma vertex Punta
            #pragma fragment Colore
            #pragma multi_compile _ _ADDITIONAL_LIGHTS
            #pragma multi_compile _ _CLUSTER_LIGHT_LOOP
            #include "Colonna.hlsl"
            #include "Gocce.hlsl"
            #define LATI 12
            #define PIANI 6
            int _QuanteFerme; float4 _Ferma[8], _FermaScafo[8];
            StructuredBuffer<float4> _Coste; // x, z, verso del largo in radianti, quanto è di scoglio
            struct V { float4 cs : SV_POSITION; float4 k : TEXCOORD0; float4 s : TEXCOORD1; float3 ws : TEXCOORD2; half3 n : TEXCOORD3; half3 luce : TEXCOORD4; half fitto : TEXCOORD5; }; // k: di lato, in su, età, quanto è salita; s: metri lungo la costa, caso, forza

            V Punta(uint v : SV_VertexID, uint n : SV_InstanceID) {
                V o = (V)0; o.cs = float4(2, 2, 2, 1); Getto c = Colonna(_Coste[n]); if (!c.vivo || c.t < 0 || c.t > 2.2) return o;
                uint quadro = v / 6; v %= 6; float u = ((quadro % LATI) + (v == 1 || v == 2 || v == 4 ? 1 : 0)) / (float)LATI * 2 - 1, su = ((quadro / LATI) + (v == 2 || v == 4 || v == 5 ? 1 : 0)) / (float)PIANI, t = c.t;
                for (int s = 0; s < _QuanteFerme; s++) { float2 da = c.p - _Ferma[s].xy; float si = sin(_Ferma[s].z), co = cos(_Ferma[s].z); if (abs(dot(da, float2(co, -si))) < _FermaScafo[s].y + 1.4 && abs(dot(da, float2(si, co))) < _FermaScafo[s].x * .5 + 1.4) return o; }
                float spinta = Spinta(c, u), alta = Alta(spinta, t), eta = saturate(t * PESO / (2 * spinta)), pancia = 1 - u * u;
                float2 p = c.p + c.lungo * u * c.larga * min(1, .55 + t * .9) * (1 + .3 * su) + c.fuori * Sporge(c, u, su, eta, t); float3 ws = float3(-p.x, su * alta - .12, p.y);
                o.cs = TransformWorldToHClip(ws); o.ws = ws; o.k = float4(u, su, eta, alta); o.s = float4(dot(c.p, c.lungo) + u * c.larga, c.seme, c.forza, t);
                float2 nn = c.fuori * (.5 + pancia * .5) + c.lungo * u * .9; o.n = normalize(half3(-nn.x, .3 + su * .3, nn.y));
                o.luce = LuceQui(ws + float3(0, .4, 0), o.cs); o.fitto = (1 - Foschia(p) * .9) * smoothstep(.02, .35, alta); return o;
            }
            half4 Colore(V i) : SV_Target {
                float u = i.k.x, su = i.k.y; half eta = i.k.z, orlo = u * u * u * u;
                // L'acqua si stira salendo: le venature seguono la spinta e scorrono verso l'alto.
                float2 c = float2(i.s.x * .85, su * 1.1 - i.s.w * .9) + i.s.y; half3 a = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, c * float2(.42, .16)).rgb, b = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, c * float2(1.1, .5) + a.b * .08).rgb;
                half vena = Rumore(c * float2(5.5, 1.5)), destra = Rumore(c * float2(5.5, 1.5) + float2(.35, 0)), sopra = Rumore(c * float2(5.5, 1.5) + float2(0, .35));
                half3 lato = normalize(half3(i.n.z, 0, -i.n.x)), n = normalize(i.n + lato * ((vena - destra) * 2.2) + half3(0, (vena - sopra) * 1.6, 0)), verso = GetWorldSpaceNormalizeViewDir(i.ws); if (dot(n, verso) < 0) n = -n;
                // In basso è piena; in cima, ai lati e con il tempo si buca, si sfilaccia e lascia il posto alle gocce.
                half filo = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, float2(i.s.x * .62 + i.s.y * 5, su * .09 - i.s.w * .07 + i.s.y)).b, trama = filo * .55 + vena * .35 + b.b * .2, dito = SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, float2(i.s.x * .17 + i.s.y, i.s.w * .05)).b * .5 + SAMPLE_TEXTURE2D(_Bolle, sampler_Bolle, float2(i.s.x * .47 + i.s.y * 3 + (a.b - .5) * .12, su * .12 - i.s.w * .15)).b * .5, cima = .3 + .85 * dito, alto = saturate(su / cima), strappo = smoothstep(.35, 1.05, alto) * (.85 + .3 * eta) + orlo * .7 + eta * eta * eta * .75, piena = smoothstep(strappo - .12, strappo + .22, trama + (b.g - .5) * .35);
                half quanta = saturate(.04 + smoothstep(.2, .95, alto) * .62 + eta * .5 + orlo * .3), rete = a.r * .4 + b.g * .3 + vena * .4, bianca = smoothstep(1.02 - quanta, 1.24 - quanta, rete);
                bianca = max(bianca, smoothstep(.22, 0, i.ws.y) * .8); bianca = max(bianca, (1 - smoothstep(strappo + .02, strappo + .3, trama)) * .8);
                Light sole = GetMainLight(); half radente = pow(1 - saturate(dot(n, verso)), 4), chiaro = .62 + .5 * saturate(dot(n, sole.direction));
                half3 acqua = lerp(half3(.035, .26, .31), half3(.2, .62, .6), saturate(su * .75 + eta * .25 + vena * .35 - .1)) * .95 * i.luce * chiaro;
                acqua = lerp(acqua, _LuceCielo.rgb * half3(.95, 1.1, 1.2), radente * .55) + sole.color * pow(saturate(dot(n, normalize(sole.direction + verso))), 70) * .9;
                half3 schiuma = half3(1.22, 1.35, 1.35) * i.luce * (.68 + .3 * vena + .22 * chiaro);
                half fitto = piena * lerp(.84, .97, bianca) * i.fitto; return half4(Vela(lerp(acqua, schiuma, bianca), i.ws) * fitto, fitto);
            }
            ENDHLSL
        }
    }
}
