import { courses, vehicles, type CourseId, type Pose, type VehicleId } from '../street/courses'

export function kerbClearance(pose: Pose, course: CourseId, vehicle: VehicleId): number {
  const { length, width } = vehicles[vehicle]
  const extent = (length * Math.abs(Math.sin(pose.heading)) + width * Math.abs(Math.cos(pose.heading))) / 2
  return courses[course].bounds.maxZ - (pose.z + extent)
}
