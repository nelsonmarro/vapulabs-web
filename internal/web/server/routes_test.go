package server

import (
	"io"
	"log"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/nelsonmarro/vapulabs-web/config"
)

func TestResponseHeaders(t *testing.T) {
	t.Setenv("STATIC_DIR", "../../../static")
	l := log.New(io.Discard, "", 0)
	h := NewServer(&config.Config{}, l, l).getRoutes()

	for _, tt := range []struct{ path, wantType, wantEncoding, wantCache string }{
		{"/", "text/html", "gzip", ""},
		{"/proyectos", "text/html", "gzip", ""},
		{"/no-existe", "text/plain", "gzip", ""},
		{"/static/fonts/geist.woff2", "font/woff2", "", "max-age=31536000"},
		{"/static/img/favicons/favicon.svg", "image/svg+xml", "gzip", "max-age=604800"},
		{"/products/verith/pricing/view?annual=true", "text/event-stream", "", "no-cache"},
	} {
		r := httptest.NewRequest("GET", tt.path, nil)
		r.Header.Set("Accept-Encoding", "gzip")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		if got := w.Header().Get("Content-Type"); !strings.HasPrefix(got, tt.wantType) {
			t.Errorf("%s type = %q, want %q", tt.path, got, tt.wantType)
		}
		if got := w.Header().Get("Content-Encoding"); got != tt.wantEncoding {
			t.Errorf("%s encoding = %q, want %q", tt.path, got, tt.wantEncoding)
		}
		if got := w.Header().Get("Cache-Control"); !strings.Contains(got, tt.wantCache) {
			t.Errorf("%s cache = %q, want %q", tt.path, got, tt.wantCache)
		}
	}
}
