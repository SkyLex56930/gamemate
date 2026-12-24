import {
  Image,
  StyleSheet,
  Text,
  View,
  type ImageSourcePropType,
} from "react-native";
import { gameArt } from "./gameArt";
import { Avatar } from "./Avatar";

const games = require("../../assets/hushback/games.webp");
const frames = require("../../assets/hushback/frames.webp");
const scenes = require("../../assets/hushback/scenes.webp");

// The web, Windows and mobile clients share the same three sprite sheets.
function Tile({
  source,
  index,
  columns,
  rows,
}: {
  source: ImageSourcePropType;
  index: number;
  columns: number;
  rows: number;
}) {
  return (
    <Image
      accessible={false}
      source={source}
      resizeMode="stretch"
      style={{
        position: "absolute",
        width: `${columns * 100}%`,
        height: `${rows * 100}%`,
        top: `${-Math.floor(index / columns) * 100}%`,
        left: `${-(index % columns) * 100}%`,
      }}
    />
  );
}

export function GameLogo({ game }: { game: { id: number; name: string } }) {
  const tile = gameArt[game.id];
  return (
    <View style={styles.logo}>
      {tile?.[0] === game.name ? (
        <Tile source={games} index={tile[1]} columns={8} rows={8} />
      ) : (
        <Text style={styles.letters}>
          {game.name.slice(0, 2).toUpperCase()}
        </Text>
      )}
    </View>
  );
}

export function Scene({
  n,
  compact = false,
}: {
  n: number;
  compact?: boolean;
}) {
  return (
    <View style={[StyleSheet.absoluteFill, styles.crop]}>
      {n > 0 && (
        <View style={compact ? styles.smallScene : styles.scene}>
          <Tile source={scenes} index={n - 1} columns={1} rows={4} />
        </View>
      )}
    </View>
  );
}

export function Portrait({
  n,
  name,
  url,
  size,
}: {
  n: number;
  name: string;
  url?: string | null;
  size: number;
}) {
  const inner = Math.round(size * 0.62);
  return (
    <View style={[styles.center, { width: size, height: size }]}>
      <View style={{ borderRadius: inner / 2, overflow: "hidden" }}>
        <Avatar size={inner} name={name} url={url} />
      </View>
      {n > 0 && (
        <View style={[StyleSheet.absoluteFill, styles.trim]}>
          <Tile source={frames} index={n - 1} columns={2} rows={2} />
        </View>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  logo: {
    width: 44,
    height: 44,
    borderRadius: 11,
    backgroundColor: "#30223f",
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  letters: { color: "#E3A9FF", fontWeight: "900" },
  center: { alignItems: "center", justifyContent: "center" },
  trim: { overflow: "hidden" },
  crop: { overflow: "hidden", backgroundColor: "#26183c" },
  scene: {
    position: "absolute",
    left: "-11%",
    top: "-1%",
    height: "102%",
    width: "118%",
  },
  smallScene: {
    position: "absolute",
    left: "-35%",
    top: "-1%",
    height: "102%",
    width: "156%",
  },
});
