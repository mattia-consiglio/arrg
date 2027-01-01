// Un personaggio che parla: la figura, il viso fatto dalla via di mezzo fra le quattro forme più vicine, e le palpebre.
// Le misure sono in punti sulla figura di 768x960, con l'origine in alto a sinistra.
Shader "Hidden/Arrg/Ritratto"
{
    SubShader
    {
        Cull Off ZWrite Off ZTest Always
        Pass
        {
            HLSLPROGRAM
            #pragma vertex vert
            #pragma fragment frag
            #include "UnityCG.cginc"
            sampler2D _Figura, _Visi, _Palpebre;
            float4 _Visi_TexelSize, _Palpebre_TexelSize;
            float4 _Pezzo;      // parte della figura da leggere: scala, spostamento
            float4 _Viso;       // rettangolo del viso; larghezza zero se non serve
            float4 _Occhi;      // rettangolo delle palpebre; larghezza zero se non servono
            float4 _Bocca;      // riga, colonna, e quanto si è vicini alle successive
            float _Passo, _Respiro, _Luce;
            struct V { float4 pos : SV_POSITION; float2 uv : TEXCOORD0; };
            V vert(appdata_img v) { V o; o.pos = UnityObjectToClipPos(v.vertex); o.uv = v.texcoord; return o; }
            float4 Pieno(float4 c) { return float4(c.rgb * c.a, c.a); }
            float4 Cella(float2 p, float riga, float colonna)
            {
                float2 q = float2(colonna, riga) * (_Viso.zw + 8) + 4 + p;
                return Pieno(tex2Dlod(_Visi, float4(q.x * _Visi_TexelSize.x, 1 - q.y * _Visi_TexelSize.y, 0, 0)));
            }
            float4 frag(V i) : SV_Target
            {
                // Il respiro allunga appena la figura, ferma sul bordo in basso.
                float2 uv = float2(i.uv.x, i.uv.y / _Respiro), p = float2(uv.x * 768, (1 - uv.y) * 960);
                float4 c = Pieno(tex2Dlod(_Figura, float4(uv * _Pezzo.xy + _Pezzo.zw, 0, 0)));
                float2 v = p - _Viso.xy;
                if (_Viso.z > 0 && all(v >= 0) && all(v < _Viso.zw))
                    c = lerp(lerp(Cella(v, _Bocca.x, _Bocca.y), Cella(v, _Bocca.x, _Bocca.y + 1), _Bocca.w), lerp(Cella(v, _Bocca.x + 1, _Bocca.y), Cella(v, _Bocca.x + 1, _Bocca.y + 1), _Bocca.w), _Bocca.z);
                float2 o = p - _Occhi.xy;
                if (_Occhi.z > 0 && all(o >= 0) && all(o < _Occhi.zw))
                {
                    float2 q = clamp(o, .5, _Occhi.zw - .5) + float2(_Passo * _Occhi.z, 0);
                    float4 l = Pieno(tex2Dlod(_Palpebre, float4(q.x * _Palpebre_TexelSize.x, 1 - q.y * _Palpebre_TexelSize.y, 0, 0)));
                    c = l + c * (1 - l.a);
                }
                return float4(c.rgb / max(c.a, 1e-4) * _Luce, c.a);
            }
            ENDHLSL
        }
    }
}
