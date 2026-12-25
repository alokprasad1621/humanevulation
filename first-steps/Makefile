CXX ?= g++
CXXFLAGS ?= -std=c++17 -O2 -Wall -Wextra

first_steps: src/main.cpp src/linalg.hpp src/mesh.hpp src/render.hpp src/character.hpp
	$(CXX) $(CXXFLAGS) -o $@ src/main.cpp

run: first_steps
	./first_steps

clean:
	rm -f first_steps

.PHONY: run clean
