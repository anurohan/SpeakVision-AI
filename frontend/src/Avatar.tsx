import { useLoader } from "@react-three/fiber";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { Mesh, Box3, Vector3, Quaternion } from "three";
import { useMemo, Suspense } from "react";
import { clone } from "three/examples/jsm/utils/SkeletonUtils.js";
import { Canvas, useFrame } from "@react-three/fiber";
import { useRef, Component, type ReactNode } from "react";
import type { Group } from "three";
type Props = { name: string; state: string; lip: { current: number } };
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
function Custom({ url, state, lip }: Props & { url: string }) {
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
    scene.scale.multiplyScalar(scale);
    scene.position.sub(center.multiplyScalar(scale));
    const meshes: Mesh[] = [];
    scene.traverse((o) => {
      if (o instanceof Mesh && o.morphTargetDictionary) meshes.push(o);
    });
    return { scene, meshes, head, rest: head?.rotation.clone() };
  }, [gltf]);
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
  const url =
    p.name === "Maya"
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
