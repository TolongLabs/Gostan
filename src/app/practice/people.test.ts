import * as T from 'three'
import { describe, expect, it } from 'vitest'
import { gait, makePerson, stride } from './people'

describe('gait', () => {
  it('depends only on distance and movement', () => {
    const first = gait(2.37, true)
    gait(0.14, false)
    expect(gait(2.37, true)).toEqual(first)
  })

  it.each([-3, 0, stride / 4, 25])('stands naturally at distance %s', (distance) => {
    expect(gait(distance, false)).toEqual({
      leftHip: 0,
      rightHip: 0,
      leftKnee: 0,
      rightKnee: 0,
      leftShoulder: 0,
      rightShoulder: 0,
      leftElbow: -0.25,
      rightElbow: -0.25,
      bob: 0,
      sway: 0
    })
  })

  it.each([stride / 4, (3 * stride) / 4])('swings opposing arms and legs at distance %s', (distance) => {
    const g = gait(distance, true)
    expect(Math.abs(g.leftHip)).toBeCloseTo(0.45)
    expect(g.leftHip).toBe(-g.rightHip)
    expect(g.leftShoulder * g.leftHip).toBeLessThan(0)
    expect(g.rightShoulder * g.rightHip).toBeLessThan(0)
  })

  it('flexes only the advancing knee as the feet pass', () => {
    expect(gait(0, true)).toMatchObject({ leftKnee: 0.6, rightKnee: 0 })
    expect(gait(stride / 2, true)).toMatchObject({ leftKnee: 0, rightKnee: 0.6 })
  })
})

describe.each([0, 1, 2, 3])('pedestrian %i', (variant) => {
  it('stands on the ground at the specified height', () => {
    const { group, height } = makePerson(variant)
    expect(group).toBeInstanceOf(T.Group)
    expect(group.userData.variant).toBe(variant)
    expect(height).toBe([1.58, 1.72, 1.66, 1.68][variant])
    expect(height).toBeGreaterThanOrEqual(1.55)
    expect(height).toBeLessThanOrEqual(1.8)
    const bounds = new T.Box3().setFromObject(group)
    expect(bounds.min.y).toBeCloseTo(0, 5)
    expect(Math.abs(bounds.max.y - bounds.min.y - height)).toBeLessThan(0.08)
  })

  it('reproduces joint rotations when a distance is revisited', () => {
    const { group, pose } = makePerson(variant)
    const joints = group.getObjectsByProperty('type', 'Group')
    const rotations = () => joints.map((joint) => joint.rotation.toArray())
    const standing = rotations()
    pose(stride / 8, true)
    const walking = rotations()
    expect(walking).not.toEqual(standing)
    pose(0, false)
    expect(rotations()).toEqual(standing)
    pose(stride / 8, true)
    expect(rotations()).toEqual(walking)
  })

  it('moves the left foot towards local +Z on a positive hip swing', () => {
    const { group, pose } = makePerson(variant)
    pose(stride / 4, true)
    const footZ = (side: string) => group.getObjectByName(side + 'Foot')!.getWorldPosition(new T.Vector3()).z
    expect(footZ('left')).toBeGreaterThan(0)
    expect(footZ('right')).toBeLessThan(0)
  })
})
