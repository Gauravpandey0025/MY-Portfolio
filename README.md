# Gaurav Pandey, portfolio

Live at https://gauravpandey0025.github.io/MY-Portfolio/

A static site: plain HTML, CSS and JavaScript modules. There is no build step and nothing to install.

## Run it

```
python -m http.server 8000
```

Then open http://localhost:8000. Opening `index.html` directly will not work, because browsers block modules on `file://`.

## Where things are

| File | What it does |
| --- | --- |
| `index.html` | All the text: projects, case studies, experience, skills, certificates |
| `style.css` | Colours, type and layout. The colours are at the top |
| `js/main.js` | Page behaviour: navigation, project scroll, case studies, skills, contact form, search |
| `js/field.js` | The 3D scene and its motion (Three.js) |
| `js/formations.js` | The shapes the pixels build, each from project data |
| `js/lab.js` | The live demo |
| `js/sales-model.js` | The trained sales model, running in the browser |
| `assets/lab/` | Model weights and the data behind the shapes |

## Common changes

- **Résumé:** replace `assets/Gaurav_Pandey_Resume.pdf` and `assets/Gaurav_Pandey_Resume.webp`, and keep the file names. The second is a picture of the page, for phones that can't show PDFs.
- **A certificate:** copy one `<li>` in the Certificates section of `index.html`.
- **A project:** add a `.panel`, a `.rail` button and a `case-…` dialog in `index.html`, then a shape in `js/formations.js`.

## Check the model

```
node --test tests/models.test.mjs
```

This compares the browser model with the original Python results.

## Credits

[Three.js](https://threejs.org) (MIT). [Mona Sans](https://github.com/github/mona-sans) and [Martian Mono](https://github.com/evilmartians/mono) (SIL Open Font License).
