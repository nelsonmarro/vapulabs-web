// Package server defines the HTTP routes for the web server.
package server

import (
	"net/http"
	"os"
	"path"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/nelsonmarro/vapulabs-web/internal/web/handlers"
)

func (s *Server) getRoutes() http.Handler {
	mux := chi.NewRouter()

	mux.Use(middleware.Logger)
	mux.Use(middleware.Recoverer)
	mux.Use(middleware.Compress(5))
	mux.Use(htmlByDefault)

	// Static files
	staticDir := os.Getenv("STATIC_DIR")
	if staticDir == "" {
		staticDir = "./static"
	}
	fs := http.FileServer(http.Dir(staticDir))
	mux.Handle("/static/*", cacheStatic(http.StripPrefix("/static/", fs)))

	// Handlers
	homeHandler := handlers.NewHomeHandler()
	mux.Get("/", homeHandler.ServeHTTP)

	catalogHandler := handlers.NewCatalogHandler()
	mux.Get("/productos", catalogHandler.ServeProducts)
	mux.Get("/proyectos", catalogHandler.ServeProjects)

	productHandler := handlers.NewProductHandler()
	mux.Get("/products/{id}", productHandler.ServeHTTP)
	mux.Get("/products/{id}/pricing", productHandler.ServePricing)
	mux.Get("/products/{id}/pricing/view", productHandler.ServePricingGrid)
	mux.Get("/products/{id}/download", productHandler.ServeDownload)

	contactHandler := s.createContactHandler()
	mux.Post("/contact", contactHandler.HandleSubmit)
	mux.Get("/contact/form", contactHandler.ServeForm)

	legalHandler := handlers.NewLegalHandler()
	mux.Get("/privacy", legalHandler.ServePrivacy)
	mux.Get("/legal", legalHandler.ServeTerms)

	return mux
}

// cacheStatic keeps fonts and images in the browser. CSS and JS are not
// versioned, so they are revalidated and a deploy is visible at once.
func cacheStatic(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		switch path.Ext(r.URL.Path) {
		case ".woff2":
			w.Header().Set("Cache-Control", "public, max-age=31536000")
		case ".webp", ".png", ".svg", ".ico":
			w.Header().Set("Cache-Control", "public, max-age=604800")
		default:
			w.Header().Set("Cache-Control", "no-cache")
		}
		next.ServeHTTP(w, r)
	})
}

// htmlByDefault declares pages as HTML before rendering, so they get compressed.
// Handlers that answer something else (SSE, errors) set their own type.
func htmlByDefault(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if !strings.HasPrefix(r.URL.Path, "/static/") {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
		}
		next.ServeHTTP(w, r)
	})
}
