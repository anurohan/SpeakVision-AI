import { useLoader } from "@react-three/fiber";
import Orb from "./Orb";
import {
  Group as RigGroup,
  MeshStandardMaterial,
  TorusGeometry,
  SphereGeometry,
  BoxGeometry,
} from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Mesh, Box3, Vector3, Quaternion } from "three";
import { useMemo, useEffect, Suspense } from "react";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, Component, type ReactNode } from "react";
import type { Group } from "three";
type Props = {
  name: string;
  state: string;
  lip: { current: number };
  index: number;
  visual: string;
};
function Head({ name, state, lip }: Props) {
  const head = useRef<Group>(null!),
    eyes = useRef<Group>(null!),
    mouth = useRef<Group>(null!),
    maya = name === "Maya",
    skin = maya ? "#e5a27d" : "#b97351",
    hair = "#241929";
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    head.current.rotation.y =
      0.08 * Math.sin(t * 0.9) + (state === "Thinking" ? 0.22 : 0);
    head.current.rotation.x =
      state === "Listening"
        ? 0.09 + 0.05 * Math.sin(t * 3)
        : 0.025 * Math.sin(t);
    eyes.current.scale.y = Math.min(
      1,
      Math.abs(Math.sin(t * 0.83)) * 18 + 0.02,
    );
    mouth.current.scale.y = 1 + (state === "Speaking" ? lip.current * 6 : 0);
  });
  function ball(
    color: string,
    x: number,
    y: number,
    z: number,
    a: number,
    b: number,
    c: number,
  ) {
    return (
      <mesh position={[x, y, z]} scale={[a, b, c]}>
        <sphereGeometry args={[1, 32, 24]} />
        <meshStandardMaterial color={color} />
      </mesh>
    );
  }
  return (
    <>
      <ambientLight intensity={1.6} />
      <directionalLight position={[3, 5, 4]} intensity={2.2} />
      {ball("#524ad1", 0, -1.58, 0, 1.36, 0.86, 0.62)}
      {ball(skin, 0, -0.72, 0, 0.33, 0.55, 0.33)}
      <group ref={head} position={[0, 0.2, 0]}>
        {ball(hair, 0, 0.12, -0.28, 0.86, maya ? 1.35 : 0.96, 0.72)}
        {ball(skin, 0, 0, 0, 0.75, 0.95, 0.73)}
        {[-1, 1].map((s) => (
          <group key={s}>
            {ball(skin, s * 0.73, -0.04, 0, 0.14, 0.22, 0.13)}
            {ball(hair, s * 0.29, 0.22, 0.685, 0.145, 0.027, 0.035)}
            {maya && ball(hair, s * 0.74, -0.22, -0.09, 0.17, 0.91, 0.42)}
          </group>
        ))}
        <group ref={eyes}>
          {[-1, 1].map((s) => (
            <group key={s}>
              {ball("white", s * 0.29, 0.04, 0.66, 0.132, 0.094, 0.055)}
              {ball("#382235", s * 0.29, 0.04, 0.712, 0.069, 0.083, 0.027)}
              {ball("white", s * 0.27, 0.071, 0.74, 0.019, 0.019, 0.01)}
            </group>
          ))}
        </group>
        {ball(skin, 0, -0.13, 0.709, 0.088, 0.116, 0.1)}
        <group ref={mouth} position={[0, -0.368, 0.67]}>
          {ball("#702d3f", 0, 0, 0, 0.172, 0.026, 0.032)}
        </group>
        {ball(hair, -0.18, 0.72, 0.24, 0.7, 0.39, 0.53)}
        {ball(hair, 0.48, 0.58, 0.18, 0.35, 0.43, 0.51)}
      </group>
    </>
  );
}
function Custom({ url, state, lip, index }: Props & { url: string }) {
  const gltf = useLoader(GLTFLoader, url);
  const rig = useMemo(() => {
    const scene = clone(gltf.scene),
      bounds = new Box3().setFromObject(scene),
      center = bounds.getCenter(new Vector3()),
      size = bounds.getSize(new Vector3());
    const head = scene.getObjectByName("Head");
    const eye = scene.getObjectByName("LeftEye");
    const scale = (eye ? 10.4 : 3) / size.y;
    if (eye) {
      center.y = eye.getWorldPosition(new Vector3()).y - 0.046 * size.y;
      center.z = head?.getWorldPosition(new Vector3()).z ?? 0;
      for (const side of ["Left", "Right"]) {
        const arm = scene.getObjectByName(side + "Arm"),
          elbow = scene.getObjectByName(side + "ForeArm");
        if (!arm?.parent || !elbow) continue;
        const dir = elbow
          .getWorldPosition(new Vector3())
          .sub(arm.getWorldPosition(new Vector3()))
          .normalize();
        const rest = new Vector3(
          Math.sign(dir.x) * 0.14,
          -1,
          0.035,
        ).normalize();
        const parent = arm.parent.getWorldQuaternion(new Quaternion());
        arm.quaternion.premultiply(
          parent
            .clone()
            .invert()
            .multiply(new Quaternion().setFromUnitVectors(dir, rest))
            .multiply(parent),
        );
      }
    }
    const variant = Math.floor(index / 2);
    const owned: Array<{ dispose: () => void }> = [];
    if (head && eye && variant) {
      const origin = eye.getWorldPosition(new Vector3());
      const unit = Math.abs(origin.x) || 0.032;
      const accessories = new RigGroup();
      accessories.position.set(0, origin.y, origin.z);
      accessories.scale.setScalar(unit);
      function part(
        geometry: SphereGeometry | TorusGeometry | BoxGeometry,
        color: string,
        x: number,
        y: number,
        z: number,
        sx = 1,
        sy = 1,
        sz = 1,
      ) {
        const mat = new MeshStandardMaterial({ color, roughness: 0.64 });
        const mesh = new Mesh(geometry, mat);
        mesh.position.set(x, y, z);
        mesh.scale.set(sx, sy, sz);
        accessories.add(mesh);
        owned.push(geometry, mat);
        return mesh;
      }
      const cloth = ["", "#273957", "#953842", "#353047", "#145850"][variant];
      if (variant === 1 || variant === 3) {
        for (const side of [-1, 1]) {
          part(
            new TorusGeometry(0.81, 0.063, 8, 36),
            variant === 1 ? "#23202b" : "#aa7438",
            side,
            0,
            1.08,
            1,
            variant === 1 ? 0.8 : 1,
            1,
          );
          part(
            new BoxGeometry(0.09, 0.1, 2.1),
            "#393444",
            side * 1.82,
            0.08,
            0.05,
          );
        }
        part(new BoxGeometry(0.4, 0.095, 0.12), "#443830", 0, 0.08, 1.1);
      }
      if (variant === 2) {
        part(
          new SphereGeometry(1, 40, 24),
          cloth,
          0,
          2.12,
          -1.5,
          2.65,
          1.92,
          3.38,
        );
        part(
          new SphereGeometry(1, 40, 16),
          cloth,
          0,
          1.66,
          1.05,
          2.6,
          0.17,
          1.78,
        );
      }
      if (variant === 3 || variant === 4) {
        for (const side of [-1, 1]) {
          part(
            new SphereGeometry(1, 24, 18),
            cloth,
            side * 2.64,
            -0.22,
            -1.37,
            0.67,
            1.19,
            1.02,
          );
          part(
            new SphereGeometry(1, 24, 18),
            "#242337",
            side * 2.93,
            -0.22,
            -1.37,
            0.48,
            0.92,
            0.79,
          );
        }
        part(
          new TorusGeometry(2.84, 0.17, 10, 48, Math.PI),
          "#242337",
          0,
          0.16,
          -1.42,
          1,
          1.32,
          1,
        );
      }
      head.attach(accessories);
      head.scale.x *= [1, 0.94, 1.075, 1.03, 0.96][variant];
      head.scale.y *= [1, 1.04, 0.97, 0.95, 1.02][variant];
    }
    scene.scale.multiplyScalar(scale);
    scene.position.sub(center.multiplyScalar(scale));
    const meshes: Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof Mesh && variant) {
        if (o.name === "Wolf3D_Glasses") o.visible = false;
        if (
          /outfit_top|Wolf3D_Hair|AvatarHead|Wolf3D_Head|AvatarBody|Wolf3D_Body/i.test(
            o.name,
          ) &&
          !Array.isArray(o.material)
        ) {
          o.material = o.material.clone();
          owned.push(o.material);
          if (/outfit_top/i.test(o.name)) {
            o.material.map = null;
            o.material.color.set(
              ["", "#34486d", "#8e3b48", "#493770", "#15786d"][variant],
            );
          } else if (o.name === "Wolf3D_Hair") {
            o.material.map = null;
            o.material.color.set(
              ["", "#67351e", "#251b16", "#bf7b43", "#261829"][variant],
            );
          } else
            o.material.color.multiplyScalar(
              [1, 0.81, 0.59, 0.94, 0.46][variant],
            );
        }
      }
      if (o instanceof Mesh && o.morphTargetDictionary) meshes.push(o);
    });
    return { scene, meshes, head, rest: head?.rotation.clone(), owned };
  }, [gltf, index]);
  useEffect(() => () => rig.owned.forEach((o) => o.dispose()), [rig]);
  const pivot = useRef<Group>(null!);
  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    if (rig.head && rig.rest) {
      const r = rig.head.rotation;
      r.x =
        rig.rest.x +
        0.025 * Math.sin(t * 2) +
        (state === "Listening" ? 0.06 * Math.sin(t * 3.2) : 0);
      r.y = rig.rest.y + 0.04 * Math.sin(t * 0.72);
      r.z = rig.rest.z + 0.026 * Math.sin(t * 1.3);
    }
    pivot.current.position.y = 0.018 * Math.sin(t * 2);
    pivot.current.rotation.y =
      0.055 * Math.sin(t) + (state === "Thinking" ? 0.1 : 0);
    for (const m of rig.meshes) {
      const dict = m.morphTargetDictionary!,
        values = m.morphTargetInfluences!;
      for (const k of ["jawOpen", "viseme_aa"])
        if (k in dict) {
          const target =
            state === "Speaking" ? Math.min(0.8, lip.current * 1.65) : 0;
          values[dict[k]] += (target - values[dict[k]]) * 0.55;
          break;
        }
      for (const k of ["mouthSmileLeft", "mouthSmileRight"])
        if (k in dict)
          values[dict[k]] =
            state === "Speaking" ? 0.12 : 0.24 + 0.05 * Math.sin(t);
      for (const k of ["eyeBlinkLeft", "eyeBlinkRight", "eyesClosed"])
        if (k in dict)
          values[dict[k]] = Math.max(0, 1 - Math.abs(Math.sin(0.87 * t)) * 15);
    }
  });
  return (
    <>
      <ambientLight intensity={1.6} />
      <directionalLight position={[4, 5, 5]} intensity={2} />
      <group ref={pivot}>
        <primitive object={rig.scene} />
      </group>
    </>
  );
}
class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed
      ? "3D unavailable · Voice mode"
      : this.props.children;
  }
}
export default function Avatar(p: Props) {
  if (p.visual !== "Human")
    return (
      <div className="coach">
        <Orb {...p} />
        <b>
          {p.name} · {p.visual} · {p.state}
        </b>
      </div>
    );
  const url =
    p.index % 2 === 1
      ? import.meta.env.VITE_MAYA_GLB || "/maya.glb"
      : import.meta.env.VITE_LEO_GLB || "/leo.glb";
  return (
    <div className="coach">
      <Guard key={url}>
        <Canvas dpr={[1, 1.5]} camera={{ position: [0, 0, 4], fov: 45 }}>
          <Suspense fallback={null}>
            {url ? <Custom {...p} url={url} /> : <Head {...p} />}
          </Suspense>
        </Canvas>
      </Guard>
      <b>
        {p.name} · {p.state}
      </b>
    </div>
  );
}
