import { Pressable, StyleSheet, Text, View } from "react-native";
import { useAccentPalette } from "../lib/mobilePreferences";
import { theme } from "../theme/theme";

export function Sections({ labels, index, select }: {labels:string[];index:number;select:(index:number)=>void}) {
  const palette = useAccentPalette();
  return <View style={ui.tabs}>
    {labels.map((label,i)=><Pressable key={label} accessibilityRole="tab" accessibilityState={{selected:i===index}}
      onPress={()=>select(i)} style={[ui.tab,i===index && {borderBottomColor:palette.light}]}>
      <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[ui.label,i===index && {color:palette.light}]}>{label}</Text>
    </Pressable>)}
  </View>;
}
export function Meter({ percent }: {percent:number}) {
  const palette = useAccentPalette();
  const value = Math.max(0,Math.min(100,Math.round(percent)));
  return <View accessibilityRole="progressbar" accessibilityValue={{ min:0, max:100, now:value }} style={ui.track}>
    <View style={{width:(value+"%") as `${number}%`,height:5,borderRadius:8,backgroundColor:palette.primary}}/>
  </View>;
}
const ui=StyleSheet.create({
  tabs:{flexDirection:"row",alignItems:"center",gap:6},
  tab:{flex:1,borderBottomWidth:2,borderBottomColor:theme.colors.border,minHeight:44,justifyContent:"center",alignItems:"center"},
  label:{fontSize:14,fontWeight:"800",color:theme.colors.textMuted},
  track:{width:"100%",height:5,backgroundColor:theme.colors.border,borderRadius:8}
});
