import { TestBed } from '@angular/core/testing';
import { CubeSolver } from './cube-solver';

describe('CubeSolver', () => {
  it('lets colours be typed in and only allows solving when every colour appears 16 times', async () => {
    const fixture = TestBed.createComponent(CubeSolver);
    const component = fixture.componentInstance;
    component.enterByHand();
    expect(component.phase()).toBe('review');
    expect(component.countsOk()).toBe(true);

    component.brush.set(1);
    component.paint(0, 5);
    expect(component.countsOk()).toBe(false);
    component.solve();
    expect(component.phase()).toBe('review');
    expect(component.error()).toContain('16 times');
  });
});
