// La riga del caricamento: la parte da percorrere, e sopra l'inchiostro già scritto, prima bagnato e poi asciutto.
Shader "Arrg/Inchiostro"
{
    Properties { _MainTex ("Manca", 2D) = "black" {} _Percorso ("Percorso", 2D) = "white" {} _Bagnata ("Bagnata", 2D) = "black" {} _Asciutta ("Asciutta", 2D) = "black" {} }
    SubShader
    {
        Cull Off ZWrite Off ZTest Always Blend Off
        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _MainTex, _Percorso, _Bagnata, _Asciutta;
            float _Avanza, _Secca, _Bordo, _Sfumo, _Sotto;
            struct v2f { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            v2f vert(appdata_img v) { v2f o; o.pos = UnityObjectToClipPos(v.vertex); o.uv = v.texcoord; return o; }
            // I colori dell'inchiostro sono pensati per essere mescolati come si vedono, non in luce vera.
            float4 Gamma(float4 c)
            {
                #ifndef UNITY_COLORSPACE_GAMMA
                c.rgb = LinearToGammaSpace(c.rgb);
                #endif
                return c;
            }
            float4 frag(v2f i) : SV_Target
            {
                float p = tex2D(_Percorso, i.uv).r;
                float4 sotto = Gamma(tex2D(_MainTex, i.uv)) * _Sotto, bagnata = Gamma(tex2D(_Bagnata, i.uv)), asciutta = Gamma(tex2D(_Asciutta, i.uv));
                float scritto = _Avanza > 0 ? saturate((_Avanza - p) / _Bordo + .5) : 0, secco = saturate((_Secca - p) / _Sfumo + .5);
                float a = lerp(bagnata.a, asciutta.a, secco) * scritto;
                float3 c = lerp(bagnata.rgb * bagnata.a, asciutta.rgb * asciutta.a, secco) * scritto + sotto.rgb * sotto.a * (1 - a);
                a += sotto.a * (1 - a);
                c /= max(a, .001);
                #ifndef UNITY_COLORSPACE_GAMMA
                c = GammaToLinearSpace(c);
                #endif
                return float4(c, a);
            }
            ENDHLSL
        }
    }
}
