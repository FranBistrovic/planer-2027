import { describe, expect, it } from 'vitest'
import { arcPoint, handlePosition, isOnArc, moveHandle, pointPosition } from '../src/domain/sky'
import { formatDuration, goalText, sleepMinutes, toMinutes, toTime } from '../src/domain/sleep'

const between = (bed: string, wake: string) => sleepMinutes(toMinutes(bed), toMinutes(wake))
const at = (bed: string, wake: string) => ({ bed: toMinutes(bed), wake: toMinutes(wake) })
const shown = (t: { bed: number; wake: number }) => `${toTime(t.bed)} ${toTime(t.wake)}`

describe('trajanje sna', () => {
  it('računa se preko ponoći i unutar istog dana', () => {
    expect(between('23:30', '07:00')).toBe(450)
    expect(between('00:30', '08:00')).toBe(450)
    expect(between('00:00', '06:15')).toBe(375)
    expect(between('14:00', '15:30')).toBe(90)
  })

  it('zapis i usporedba s ciljem', () => {
    expect([450, 480, 25, 0].map(formatDuration)).toEqual(['7 h 30 min', '8 h', '25 min', '0 min'])
    expect(goalText(450, 480)).toBe('30 min manje od cilja')
    expect(goalText(545, 480)).toBe('1 h 5 min više od cilja')
    expect(goalText(480, 480)).toBe('točno prema cilju')
    expect(goalText(1000, 480)).toBe('provjeri vremena')
    expect(goalText(0, 480)).toBe('vremena moraju biti različita')
  })
})

describe('prozor s nebom', () => {
  it('luk ide od 18:00 do 14:00', () => {
    expect(handlePosition('bed', toMinutes('18:00'))).toBe(0)
    expect(handlePosition('bed', toMinutes('00:00'))).toBe(360)
    expect(handlePosition('wake', toMinutes('14:00'))).toBe(1200)
    const [left, top, right] = [0, 600, 1200].map(arcPoint)
    expect(left.x).toBeCloseTo(34)
    expect(top.y).toBeCloseTo(34)
    expect(right.x).toBeCloseTo(266)
  })

  it('točka na luku vraća isto vrijeme', () => {
    for (let pos = 0; pos <= 1200; pos += 5) {
      const { x, y } = arcPoint(pos)
      expect(pointPosition(x, y)).toBeCloseTo(pos, 6)
    }
    // Ispod vodoravnice nastavlja izvan raspona, pa se ručka zaustavlja na rubu.
    expect(pointPosition(40, 170)).toBeLessThan(0)
    expect(pointPosition(260, 170)).toBeGreaterThan(1200)
  })

  it('pomiče se u koracima od 5 min i ostaje na luku', () => {
    expect(shown(moveHandle(at('23:00', '07:00'), 'bed', 331.4))).toBe('23:30 07:00')
    expect(shown(moveHandle(at('23:00', '07:00'), 'bed', -80))).toBe('18:00 07:00')
    expect(shown(moveHandle(at('23:00', '07:00'), 'wake', 1300))).toBe('23:00 14:00')
  })

  it('ručke ne prelaze jedna preko druge', () => {
    expect(shown(moveHandle(at('23:00', '07:00'), 'bed', 1000))).toBe('06:55 07:00')
    expect(shown(moveHandle(at('23:00', '07:00'), 'wake', 100))).toBe('23:00 23:05')
    expect(shown(moveHandle(at('23:00', '07:03'), 'bed', 1000))).toBe('07:00 07:03')
  })

  it('vrijeme izvan luka drži ručku na rubu i može se vratiti na luk', () => {
    expect(isOnArc(toMinutes('16:00'))).toBe(false)
    expect(handlePosition('bed', toMinutes('16:00'))).toBe(0)
    expect(handlePosition('wake', toMinutes('16:00'))).toBe(1200)
    expect(shown(moveHandle(at('16:00', '17:00'), 'bed', 5))).toBe('18:05 17:00')
  })
})
