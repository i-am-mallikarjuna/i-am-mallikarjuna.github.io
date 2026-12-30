import { Routes } from '@angular/router';
import { Wildcard } from './features/wildcard/wildcard';
import { Home } from './features/home/home';
import { Playground } from './features/playground/playground';
import { Thoughts } from './features/thoughts/thoughts';
import { Destruction } from './features/destruction/destruction';
import { Resume } from './features/resume/resume';
import { Login } from './features/login/login';
import { Admin } from './features/admin/admin';
import { authGuard } from './core/guards/auth.guard';

// Full page load, since the doodle page lives outside the Angular app.
const toDrawPage = () => {
    window.location.replace('/draw/');
    return false;
};

export const routes: Routes = [
    { path: '', component: Home },       
    { path: 'contact', component: Wildcard },
    { path: 'resume', component: Resume },
    { path: 'playground', component: Playground },
    { path: 'mini-projects', redirectTo: 'playground' },
    // Lazy, since the solver and 3D view are large.
    { path: 'cube-solver', loadComponent: () => import('./features/cube-solver/cube-solver').then((m) => m.CubeSolver), data: { hideFooter: true } },
    { path: 'login', component: Login },
    { path: 'admin', component: Admin, canActivate: [authGuard] },
    // Lazy, so visitors never download the editor.
    {
        path: 'add',
        loadComponent: () => import('./features/add-content/add-content').then((m) => m.AddContent),
        canActivate: [authGuard],
        data: { hideFooter: true },
    },
    { path: 'thoughts', component: Thoughts, data: { hideFooter: true } },
    { path: 'custom-page', redirectTo: 'thoughts' },
    { path: 'destruct', component: Destruction},
    // The doodle page is a static file in public/draw; unlisted on purpose.
    { path: 'draw', children: [], canActivate: [toDrawPage] },
    { path: 'drawing', children: [], canActivate: [toDrawPage] },
    { path: '**', redirectTo: '' }
];
