import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Thoughts, toThought } from './thoughts';

describe('Thoughts', () => {
  let component: Thoughts;
  let fixture: ComponentFixture<Thoughts>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Thoughts],
    }).compileComponents();

    fixture = TestBed.createComponent(Thoughts);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders editor HTML and keeps older plain-text thoughts as text', () => {
    expect(toThought({ date: 'd', text: '<p>Hi <strong>there</strong></p>' }).html).toBe(true);
    expect(toThought({ date: 'd', text: '<h2>Title</h2>' }).html).toBe(true);
    expect(toThought({ date: 'd', text: 'I <3 code\n<p>' }).html).toBe(false);
    expect(toThought({ date: 'd', text: 'Plain words' }).html).toBe(false);
  });
});
