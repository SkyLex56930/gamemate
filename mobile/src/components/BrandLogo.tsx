import { Image, StyleSheet, type ImageStyle, type StyleProp } from "react-native";

type Props = {
  variant?: "full" | "mark";
  style?: StyleProp<ImageStyle>;
};

export function BrandLogo({ variant = "full", style }: Props) {
  const source = variant === "mark"
    ? require("../../assets/hushback/ghost.png")
    : require("../../assets/hushback/logo.png");

  return <Image source={source} resizeMode="contain" style={[styles.logo, style]} accessibilityLabel="HUSHBACK" />;
}

const styles = StyleSheet.create({
  logo: { width: 210, height: 80 },
});
