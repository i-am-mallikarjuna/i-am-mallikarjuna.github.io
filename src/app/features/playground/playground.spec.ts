import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DEFAULT_PINS, Playground } from './playground';

const json = (body: object) => new Response(JSON.stringify(body));

describe('Playground', () => {
  let component: Playground;
  let fixture: ComponentFixture<Playground>;

  async function create(settings: object) {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(json(settings));
    await TestBed.configureTestingModule({
      imports: [Playground],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(Playground);
    component = fixture.componentInstance;
    await fixture.whenStable();
  }

  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('shows the default pins first when the backend has no pin list', async () => {
    await create({ defaultTheme: null });
    expect(component.filteredProjects()[0].path).toBe(DEFAULT_PINS[0]);
  });

  it('orders projects by the pin list saved on the backend', async () => {
    const pins = ['mini-projects/Boo.html', 'mini-projects/vibrate.html'];
    await create({ pinnedPlayground: pins });
    expect(component.filteredProjects().slice(0, 2).map((p) => p.path)).toEqual(pins);
    expect(component.isPinned(DEFAULT_PINS[0])).toBe(false);
  });

  it('keeps pins first while searching', async () => {
    await create({ pinnedPlayground: ['mini-projects/HappyNewYear.html'] });
    component.query.set('happy');
    expect(component.filteredProjects()[0].path).toBe('mini-projects/HappyNewYear.html');
  });

  it('saves a new pin and rolls back when saving fails', async () => {
    await create({ pinnedPlayground: [] });
    const fetchSpy = vi.mocked(fetch).mockResolvedValueOnce(json({ ok: true }));
    await component.togglePin('mini-projects/Boo.html');
    expect(component.pinned()).toEqual(['mini-projects/Boo.html']);
    const body = JSON.parse(fetchSpy.mock.lastCall![1]!.body as string);
    expect(body).toMatchObject({ action: 'setPlaygroundPins', pins: ['mini-projects/Boo.html'] });

    fetchSpy.mockResolvedValueOnce(json({ ok: false, error: 'unknown action' }));
    await component.togglePin('mini-projects/Boo.html');
    expect(component.pinned()).toEqual(['mini-projects/Boo.html']);
    expect(component.message()?.error).toBe(true);
  });
});
