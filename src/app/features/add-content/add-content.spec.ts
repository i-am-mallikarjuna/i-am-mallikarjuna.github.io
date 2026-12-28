import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { ThoughtsService } from '../../core/services/thoughts';
import { AddContent } from './add-content';

@Component({ template: '' })
class Blank {}

describe('AddContent', () => {
  let component: AddContent;
  let fixture: ComponentFixture<AddContent>;
  let saveContent: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.setItem('thought_draft', '<p>Draft text</p>');
    saveContent = vi.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [AddContent],
      providers: [provideRouter([{ path: '**', component: Blank }]), { provide: ThoughtsService, useValue: { saveContent } }],
    }).compileComponents();

    fixture = TestBed.createComponent(AddContent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  afterEach(() => localStorage.removeItem('thought_draft'));

  it('restores the draft and clears it after publishing', async () => {
    expect(fixture.nativeElement.querySelector('.tiptap').textContent).toContain('Draft text');

    await component.save();

    expect(saveContent).toHaveBeenCalledWith('<p>Draft text</p>');
    expect(localStorage.getItem('thought_draft')).toBeNull();
  });
});
