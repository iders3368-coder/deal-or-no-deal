/**
 * 程序化 3D 箱体几何：圆角倒角箱体 + U 形弧形提手
 *
 * 全部输出 Cocos primitives.IGeometry，可直接交给 MeshUtils.createMesh
 * 或 meshMerge.mergeGeometries 合并，不增加 DrawCall。
 */

import { primitives, Vec3 } from 'cc';

type FaceBasis = { right: Vec3; up: Vec3; normal: Vec3 };

const FACES: FaceBasis[] = [
    { right: new Vec3(1, 0, 0), up: new Vec3(0, 1, 0), normal: new Vec3(0, 0, 1) },   // +Z
    { right: new Vec3(-1, 0, 0), up: new Vec3(0, 1, 0), normal: new Vec3(0, 0, -1) }, // -Z
    { right: new Vec3(0, 0, -1), up: new Vec3(0, 1, 0), normal: new Vec3(1, 0, 0) },  // +X
    { right: new Vec3(0, 0, 1), up: new Vec3(0, 1, 0), normal: new Vec3(-1, 0, 0) },  // -X
    { right: new Vec3(1, 0, 0), up: new Vec3(0, 0, -1), normal: new Vec3(0, 1, 0) },  // +Y
    { right: new Vec3(1, 0, 0), up: new Vec3(0, 0, 1), normal: new Vec3(0, -1, 0) }   // -Y
];

function clamp(v: number, lo: number, hi: number): number {
    return v < lo ? lo : v > hi ? hi : v;
}

/**
 * 圆角倒角长方体：把细分立方体表面点投影到「内芯盒 + bevel 半径」的圆角壳上。
 * 平面区域保持平直法线，棱边与角落产生连续过渡的高光带。
 */
export function createBeveledBox(
    width: number,
    height: number,
    depth: number,
    bevel: number,
    segments = 4
): primitives.IGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];

    const halfX = width / 2;
    const halfY = height / 2;
    const halfZ = depth / 2;
    const ix = Math.max(0.001, halfX - bevel);
    const iy = Math.max(0.001, halfY - bevel);
    const iz = Math.max(0.001, halfZ - bevel);
    let vertexOffset = 0;

    for (const face of FACES) {
        const extent = (v: Vec3): number =>
            Math.abs(v.x) * halfX + Math.abs(v.y) * halfY + Math.abs(v.z) * halfZ;
        const rExt = extent(face.right);
        const uExt = extent(face.up);
        const nExt = extent(face.normal);

        for (let j = 0; j <= segments; j += 1) {
            const v = (j / segments) * 2 - 1;
            for (let i = 0; i <= segments; i += 1) {
                const u = (i / segments) * 2 - 1;
                const qx = face.right.x * u * rExt + face.up.x * v * uExt + face.normal.x * nExt;
                const qy = face.right.y * u * rExt + face.up.y * v * uExt + face.normal.y * nExt;
                const qz = face.right.z * u * rExt + face.up.z * v * uExt + face.normal.z * nExt;

                // 按对应半轴求内芯点
                const cx = clamp(qx, -ix, ix);
                const cy = clamp(qy, -iy, iy);
                const cz = clamp(qz, -iz, iz);
                let dx = qx - cx;
                let dy = qy - cy;
                let dz = qz - cz;
                let len = Math.hypot(dx, dy, dz);
                if (len < 1e-6) {
                    dx = face.normal.x;
                    dy = face.normal.y;
                    dz = face.normal.z;
                    len = 1;
                }
                const nx = dx / len;
                const ny = dy / len;
                const nz = dz / len;

                positions.push(cx + nx * bevel, cy + ny * bevel, cz + nz * bevel);
                normals.push(nx, ny, nz);
                uvs.push((u + 1) * 0.5, (v + 1) * 0.5);
            }
        }
        const stride = segments + 1;
        for (let j = 0; j < segments; j += 1) {
            for (let i = 0; i < segments; i += 1) {
                const a = vertexOffset + j * stride + i;
                const b = a + 1;
                const c = a + stride + 1;
                const d = a + stride;
                indices.push(a, b, c, a, c, d);
            }
        }
        vertexOffset += stride * stride;
    }

    return { positions, normals, uvs, indices };
}

/**
 * U 形提手：沿 XY 平面内的 U 形路径扫掠圆管，替代原先的三个方条部件。
 * 坐标相对箱体原点，默认横跨 [-halfSpan, halfSpan]，顶部在 topY。
 */
export function createHandleGeometry(
    halfSpan: number,
    topY: number,
    baseY: number,
    tubeRadius: number,
    arcSegments = 10,
    radialSegments = 8
): primitives.IGeometry {
    const path: Vec3[] = [];
    // 左立柱
    path.push(new Vec3(-halfSpan, baseY, 0));
    path.push(new Vec3(-halfSpan, topY, 0));
    // 半圆顶
    for (let i = 1; i <= arcSegments; i += 1) {
        const angle = Math.PI - (Math.PI * i) / arcSegments;
        path.push(new Vec3(Math.cos(angle) * halfSpan, topY + Math.sin(angle) * halfSpan, 0));
    }
    // 右立柱
    path.push(new Vec3(halfSpan, baseY, 0));

    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const binormal = new Vec3(0, 0, 1);

    for (let p = 0; p < path.length; p += 1) {
        const prev = path[Math.max(0, p - 1)];
        const next = path[Math.min(path.length - 1, p + 1)];
        const tangent = new Vec3(next.x - prev.x, next.y - prev.y, next.z - prev.z);
        const tLen = Math.hypot(tangent.x, tangent.y, tangent.z) || 1;
        tangent.x /= tLen;
        tangent.y /= tLen;
        tangent.z /= tLen;
        // XY 平面内的法向 = tangent × binormal
        const normal = new Vec3(
            tangent.y * binormal.z - tangent.z * binormal.y,
            tangent.z * binormal.x - tangent.x * binormal.z,
            tangent.x * binormal.y - tangent.y * binormal.x
        );
        const nLen = Math.hypot(normal.x, normal.y, normal.z) || 1;
        normal.x /= nLen;
        normal.y /= nLen;
        normal.z /= nLen;

        for (let r = 0; r <= radialSegments; r += 1) {
            const a = (r / radialSegments) * Math.PI * 2;
            const ca = Math.cos(a);
            const sa = Math.sin(a);
            const nx = normal.x * ca + binormal.x * sa;
            const ny = normal.y * ca + binormal.y * sa;
            const nz = normal.z * ca + binormal.z * sa;
            positions.push(
                path[p].x + nx * tubeRadius,
                path[p].y + ny * tubeRadius,
                path[p].z + nz * tubeRadius
            );
            normals.push(nx, ny, nz);
            uvs.push(p / (path.length - 1), r / radialSegments);
        }
    }

    const stride = radialSegments + 1;
    for (let p = 0; p < path.length - 1; p += 1) {
        for (let r = 0; r < radialSegments; r += 1) {
            const a = p * stride + r;
            const b = a + stride;
            const c = b + 1;
            const d = a + 1;
            indices.push(a, b, c, a, c, d);
        }
    }
    return { positions, normals, uvs, indices };
}
