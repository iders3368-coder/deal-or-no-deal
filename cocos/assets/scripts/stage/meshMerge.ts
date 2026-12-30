/**
 * 静态网格合并工具
 *
 * 把多个基础几何体按位置/缩放/旋转烘进同一个顶点缓冲，合并成单个 Mesh。
 * 用途：把箱子包边、提手、灯柱、LED 灯带等静态部件合并，减少 DrawCall。
 * 只支持轴对齐缩放与欧拉角旋转，不做蒙皮/动画。
 */

import { primitives, utils, Vec3, type Mesh } from 'cc';

export interface MeshPart {
    geometry: primitives.IGeometry;
    position?: Vec3;
    scale?: Vec3;
    /** 欧拉角（度） */
    rotation?: Vec3;
}

const DEG2RAD = Math.PI / 180;

/** 欧拉角（度，XYZ 顺序）转 3×3 旋转矩阵（行优先） */
function eulerMatrix(deg: Vec3): number[] {
    const rx = deg.x * DEG2RAD;
    const ry = deg.y * DEG2RAD;
    const rz = deg.z * DEG2RAD;
    const cx = Math.cos(rx);
    const sx = Math.sin(rx);
    const cy = Math.cos(ry);
    const sy = Math.sin(ry);
    const cz = Math.cos(rz);
    const sz = Math.sin(rz);
    // R = Rx * Ry * Rz
    return [
        cy * cz, -cy * sz, sy,
        cx * sz + sx * sy * cz, cx * cz - sx * sy * sz, -sx * cy,
        sx * sz - cx * sy * cz, sx * cz + cx * sy * sz, cx * cy
    ];
}

function applyMatrix(m: number[], x: number, y: number, z: number): [number, number, number] {
    return [
        m[0] * x + m[1] * y + m[2] * z,
        m[3] * x + m[4] * y + m[5] * z,
        m[6] * x + m[7] * y + m[8] * z
    ];
}

/** 合并多个几何体为一个 IGeometry（position / normal / uv / index 全部拼接） */
export function mergeGeometries(parts: MeshPart[]): primitives.IGeometry {
    const positions: number[] = [];
    const normals: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    let vertexOffset = 0;

    for (const part of parts) {
        const geo = part.geometry;
        const pos = part.position;
        const scale = part.scale || new Vec3(1, 1, 1);
        const rot = part.rotation ? eulerMatrix(part.rotation) : null;
        const ox = pos ? pos.x : 0;
        const oy = pos ? pos.y : 0;
        const oz = pos ? pos.z : 0;

        const srcPos = geo.positions;
        for (let i = 0; i < srcPos.length; i += 3) {
            let x = srcPos[i] * scale.x;
            let y = srcPos[i + 1] * scale.y;
            let z = srcPos[i + 2] * scale.z;
            if (rot) {
                [x, y, z] = applyMatrix(rot, x, y, z);
            }
            positions.push(x + ox, y + oy, z + oz);
        }

        const srcN = geo.normals;
        if (srcN) {
            for (let i = 0; i < srcN.length; i += 3) {
                // 非均匀缩放的法线用逆缩放近似
                let nx = srcN[i] / (Math.abs(scale.x) < 1e-5 ? 1e-5 : scale.x);
                let ny = srcN[i + 1] / (Math.abs(scale.y) < 1e-5 ? 1e-5 : scale.y);
                let nz = srcN[i + 2] / (Math.abs(scale.z) < 1e-5 ? 1e-5 : scale.z);
                if (rot) {
                    [nx, ny, nz] = applyMatrix(rot, nx, ny, nz);
                }
                const len = Math.hypot(nx, ny, nz) || 1;
                normals.push(nx / len, ny / len, nz / len);
            }
        }

        if (geo.uvs) {
            for (let i = 0; i < geo.uvs.length; i += 1) uvs.push(geo.uvs[i]);
        }

        const srcIdx = geo.indices;
        if (srcIdx) {
            for (let i = 0; i < srcIdx.length; i += 1) indices.push(srcIdx[i] + vertexOffset);
        }
        vertexOffset += srcPos.length / 3;
    }

    return { positions, normals, uvs, indices };
}

/** 合并并创建静态 Mesh */
export function buildMergedMesh(parts: MeshPart[]): Mesh {
    return utils.MeshUtils.createMesh(mergeGeometries(parts));
}
